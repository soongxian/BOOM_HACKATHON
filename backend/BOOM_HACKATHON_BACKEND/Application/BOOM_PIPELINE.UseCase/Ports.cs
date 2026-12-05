namespace BOOM_HACKATHON_BACKEND.Application.Pipeline;

public interface IPipelineStore
{
    Task CreateAsync(SubmissionState state, CancellationToken cancellationToken);
    Task<IAsyncDisposable?> TryAcquireWorkerLockAsync(CancellationToken cancellationToken);
    Task<SubmissionState?> GetAsync(Guid submissionId, CancellationToken cancellationToken);
    Task<SubmissionState?> GetNextAsync(CancellationToken cancellationToken);
    Task<bool> SaveAsync(SubmissionState state, string eventType, string message, CancellationToken cancellationToken);
    Task<IReadOnlyList<PipelineEvent>> GetEventsAfterAsync(Guid submissionId, long afterId, CancellationToken cancellationToken);
    Task<IReadOnlyList<AuditRecord>> GetAuditLogsAsync(CancellationToken cancellationToken);
    Task<(string Kind, SubmissionState? State)> DecideAsync(Guid submissionId, string actor, string action, string? comment, CancellationToken cancellationToken);
}

public interface IPipelineAi
{
    Task<SemanticReport> ReviewSemanticsAsync(SubmissionState submission, CancellationToken cancellationToken);
    Task<InvestigationReport> InvestigateAsync(SubmissionState submission, CancellationToken cancellationToken);
}
