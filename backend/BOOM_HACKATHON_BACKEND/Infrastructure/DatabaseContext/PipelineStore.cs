using System.Data;
using System.Data.Common;
using System.Text.Json;
using BOOM_PIPELINE.UseCase;
using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace DatabaseContext;

public sealed class PipelineStore(MainDatabaseContext dbContext) : IPipelineStore
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<IAsyncDisposable?> TryAcquireWorkerLockAsync(CancellationToken cancellationToken)
    {
        var connection = dbContext.Database.GetDbConnection();
        var closeOnDispose = connection.State != ConnectionState.Open;
        if (closeOnDispose) await connection.OpenAsync(cancellationToken);
        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText = "SELECT pg_try_advisory_lock(@lock_id)";
            var parameter = command.CreateParameter();
            parameter.ParameterName = "lock_id";
            parameter.DbType = DbType.Int64;
            parameter.Value = 614_905_271_882_031L;
            command.Parameters.Add(parameter);
            var acquired = await command.ExecuteScalarAsync(cancellationToken);
            if (acquired is true) return new AdvisoryLockLease(connection, closeOnDispose);
            if (closeOnDispose) await connection.CloseAsync();
            return null;
        }
        catch
        {
            if (closeOnDispose) await connection.CloseAsync();
            throw;
        }
    }

    public async Task CreateAsync(SubmissionState state, CancellationToken cancellationToken)
    {
        state.Version = 1;
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var entity = new PIPELINE_SUBMISSION
        {
            ID = state.SubmissionId, STATUS = state.Status, STATE_JSON = JsonSerializer.Serialize(state, JsonOptions),
            CREATED_AT = state.CreatedAt, VERSION = state.Version
        };
        dbContext.PIPELINE_SUBMISSIONS.Add(entity);
        dbContext.PIPELINE_EVENTS.Add(NewEvent(state, "QUEUED", "Submission queued for validation."));
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public async Task<SubmissionState?> GetAsync(Guid submissionId, CancellationToken cancellationToken)
    {
        var entity = await dbContext.PIPELINE_SUBMISSIONS.AsNoTracking()
            .SingleOrDefaultAsync(x => x.ID == submissionId, cancellationToken);
        return entity is null ? null : Deserialize(entity);
    }

    public async Task<SubmissionState?> GetNextAsync(CancellationToken cancellationToken)
    {
        var entity = await dbContext.PIPELINE_SUBMISSIONS.AsNoTracking()
            .Where(x => x.STATUS == PipelineStatuses.Queued || x.STATUS == PipelineStatuses.HardPassed ||
                        x.STATUS == PipelineStatuses.AiPassed || x.STATUS == PipelineStatuses.Costed ||
                        x.STATUS == PipelineStatuses.Investigated)
            .OrderBy(x => x.CREATED_AT).FirstOrDefaultAsync(cancellationToken);
        return entity is null ? null : Deserialize(entity);
    }

    public async Task<bool> SaveAsync(SubmissionState state, string eventType, string message,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var entity =
            await dbContext.PIPELINE_SUBMISSIONS.SingleOrDefaultAsync(x => x.ID == state.SubmissionId,
                cancellationToken);
        if (entity is null) return false;
        entity.STATUS = state.Status;
        entity.STATE_JSON = JsonSerializer.Serialize(state, JsonOptions);
        entity.VERSION = state.Version + 1;
        dbContext.Entry(entity).Property(x => x.VERSION).OriginalValue = state.Version;
        dbContext.PIPELINE_EVENTS.Add(NewEvent(state, eventType, message));
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            state.Version = entity.VERSION;
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            await transaction.RollbackAsync(cancellationToken);
            dbContext.ChangeTracker.Clear();
            return false;
        }
    }

    public async Task<IReadOnlyList<PipelineEvent>> GetEventsAfterAsync(Guid submissionId, long afterId,
        CancellationToken cancellationToken)
    {
        var rows = await dbContext.PIPELINE_EVENTS.AsNoTracking()
            .Where(x => x.SUBMISSION_ID == submissionId && x.ID > afterId).OrderBy(x => x.ID).Take(500)
            .ToListAsync(cancellationToken);
        return rows.Select(row =>
        {
            var payload = JsonSerializer.Deserialize<EventPayload>(row.EVENT_JSON, JsonOptions) ?? new EventPayload();
            return new PipelineEvent(row.ID, row.SUBMISSION_ID, payload.At, payload.Type, payload.Status,
                payload.Message);
        }).ToArray();
    }

    public async Task<IReadOnlyList<AuditRecord>> GetAuditLogsAsync(CancellationToken cancellationToken)
    {
        var rows = await (from audit in dbContext.AUDIT_LOGS.AsNoTracking()
                join submission in dbContext.PIPELINE_SUBMISSIONS.AsNoTracking()
                    on audit.SUBMISSION_ID equals submission.ID into submissions
                from submission in submissions.DefaultIfEmpty()
                orderby audit.DECIDED_AT descending
                select new { Audit = audit, Submission = submission })
            .ToArrayAsync(cancellationToken);

        return rows.Select(row =>
        {
            var audit = row.Audit;
            var state = row.Submission is null ? null : Deserialize(row.Submission);
            return new AuditRecord(audit.ID, audit.SUBMISSION_ID, audit.REVIEWER_NAME, audit.DECISION,
                audit.COMMENT, audit.SNAPSHOT_DELTA, audit.DECIDED_AT)
            {
                Title = state?.Title ?? state?.Proposed.PartName,
                CostDeltaPct = state?.Cost?.CostDeltaPct,
                RiskLevel = state?.InvestigationReport?.RiskLevel
            };
        }).ToArray();
    }

    public async Task<(string Kind, SubmissionState? State)> DecideAsync(Guid submissionId, string actor, string action,
        string? comment, CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var entity =
            await dbContext.PIPELINE_SUBMISSIONS.SingleOrDefaultAsync(x => x.ID == submissionId, cancellationToken);
        if (entity is null) return ("not_found", null);
        var state = Deserialize(entity);
        if (state.Status != PipelineStatuses.AwaitingFinance) return ("conflict", state);
        state.Status = action == "APPROVE" ? "FINANCE_APPROVED" : "FINANCE_REJECTED";
        state.Decision = new FinanceDecision(action, actor, comment);
        state.CompletedAt = DateTime.UtcNow;
        entity.STATUS = state.Status;
        entity.STATE_JSON = JsonSerializer.Serialize(state, JsonOptions);
        entity.VERSION++;
        dbContext.Entry(entity).Property(x => x.VERSION).OriginalValue = state.Version;
        dbContext.AUDIT_LOGS.Add(new AUDIT_LOG
        {
            ID = Guid.NewGuid(), SUBMISSION_ID = submissionId, REVIEWER_NAME = actor, DECISION = action,
            COMMENT = comment, SNAPSHOT_DELTA = state.Cost?.CostDelta ?? 0m, DECIDED_AT = DateTime.UtcNow
        });
        dbContext.PIPELINE_EVENTS.Add(NewEvent(state, "FINANCE_DECISION", $"Finance decision recorded: {action}."));
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            state.Version = entity.VERSION;
            return ("success", state);
        }
        catch (DbUpdateConcurrencyException)
        {
            await transaction.RollbackAsync(cancellationToken);
            dbContext.ChangeTracker.Clear();
            return ("conflict", null);
        }
    }

    private static SubmissionState Deserialize(PIPELINE_SUBMISSION entity)
    {
        var state = JsonSerializer.Deserialize<SubmissionState>(entity.STATE_JSON, JsonOptions) ??
                    throw new InvalidDataException("Stored pipeline state is invalid.");
        state.Version = entity.VERSION;
        return state;
    }

    private static PIPELINE_EVENT NewEvent(SubmissionState state, string type, string message) => new()
    {
        SUBMISSION_ID = state.SubmissionId,
        EVENT_JSON =
            JsonSerializer.Serialize(
                new EventPayload { At = DateTime.UtcNow, Type = type, Status = state.Status, Message = message },
                JsonOptions)
    };

    private sealed class AdvisoryLockLease(DbConnection connection, bool closeConnection) : IAsyncDisposable
    {
        public async ValueTask DisposeAsync()
        {
            try
            {
                await using var command = connection.CreateCommand();
                command.CommandText = "SELECT pg_advisory_unlock(@lock_id)";
                var parameter = command.CreateParameter();
                parameter.ParameterName = "lock_id";
                parameter.DbType = DbType.Int64;
                parameter.Value = 614_905_271_882_031L;
                command.Parameters.Add(parameter);
                await command.ExecuteScalarAsync();
            }
            finally
            {
                if (closeConnection) await connection.CloseAsync();
            }
        }
    }

    private sealed class EventPayload
    {
        public DateTime At { get; set; }
        public string Type { get; set; } = "";
        public string Status { get; set; } = "";
        public string Message { get; set; } = "";
    }
}
