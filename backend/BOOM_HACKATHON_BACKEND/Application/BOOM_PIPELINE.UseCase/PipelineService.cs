using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace BOOM_PIPELINE.UseCase;

public sealed class PipelineService(IPipelineStore store, IPipelineAi ai, ILogger<PipelineService> logger)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<PipelineOutcome> CreateAsync(SubmissionRequest request, CancellationToken cancellationToken)
    {
        if (request.Baseline is null || request.Proposed is null)
            return new("invalid", Message: "Both baseline and proposed BOMs are required.");
        if (string.IsNullOrWhiteSpace(request.SubmittedBy) || request.SubmittedBy.Trim().Length > 100)
            return new("invalid", Message: "submitted_by is required and must be at most 100 characters.");
        if (request.MaterialityThresholdPct is < 0 or > 100)
            return new("invalid", Message: "materiality_threshold_pct must be between 0 and 100.");

        var state = new SubmissionState
        {
            SubmissionId = Guid.NewGuid(),
            Status = PipelineStatuses.Queued,
            Baseline = request.Baseline,
            Proposed = request.Proposed,
            SubmittedBy = request.SubmittedBy.Trim(),
            Title = request.Title?.Trim(),
            Department = request.Department?.Trim(),
            ChangeNotes = request.ChangeNotes?.Trim(),
            MaterialityThresholdPct = request.MaterialityThresholdPct ?? 5m,
            UseCachedAi = request.UseCachedAi,
            CreatedAt = DateTime.UtcNow
        };
        await store.CreateAsync(state, cancellationToken);
        logger.LogInformation("Pipeline submission {SubmissionId} accepted", state.SubmissionId);
        return new("accepted", state);
    }

    public Task<SubmissionState?> GetAsync(Guid id, CancellationToken cancellationToken) =>
        store.GetAsync(id, cancellationToken);

    public Task<IReadOnlyList<AuditRecord>> GetAuditLogsAsync(CancellationToken cancellationToken) =>
        store.GetAuditLogsAsync(cancellationToken);

    public Task<IReadOnlyList<PipelineEvent>> GetEventsAfterAsync(Guid id, long afterId,
        CancellationToken cancellationToken) => store.GetEventsAfterAsync(id, afterId, cancellationToken);

    public async Task<PipelineOutcome> DecideAsync(Guid id, DecisionRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Action) || string.IsNullOrWhiteSpace(request.Actor))
            return new("invalid", Message: "Action and actor are required.");
        var action = request.Action.Trim().ToUpperInvariant();
        if (action is not ("APPROVE" or "REJECT")) return new("invalid", Message: "Action must be APPROVE or REJECT.");
        var actor = request.Actor.Trim();
        if (actor.Length > 100) return new("invalid", Message: "Actor must be at most 100 characters.");
        if (request.Comment?.Length > 1000) return new("invalid", Message: "Comment must be at most 1000 characters.");
        var result = await store.DecideAsync(id, actor, action, request.Comment?.Trim(), cancellationToken);
        return result.Kind switch
        {
            "success" => new("success", result.State),
            "not_found" => new("not_found"),
            "conflict" => new("conflict", result.State, "The submission is not awaiting finance review."),
            _ => new("invalid", Message: "The finance decision could not be recorded.")
        };
    }

    public async Task<bool> ProcessNextAsync(CancellationToken cancellationToken)
    {
        await using var workerLock = await store.TryAcquireWorkerLockAsync(cancellationToken);
        if (workerLock is null) return false;
        var state = await store.GetNextAsync(cancellationToken);
        if (state is null) return false;
        var previousStatus = state.Status;
        try
        {
            switch (state.Status)
            {
                case PipelineStatuses.Queued:
                    state.HardRuleViolations = HardGuard.Check(state.Baseline, state.Proposed);
                    if (state.HardRuleViolations.Count > 0)
                    {
                        state.Status = PipelineStatuses.BlockedHardRule;
                        state.CompletedAt = DateTime.UtcNow;
                        await store.SaveAsync(state, "BLOCKED", "HardGuard found blocking validation issues.",
                            cancellationToken);
                    }
                    else
                    {
                        state.Status = PipelineStatuses.HardPassed;
                        await store.SaveAsync(state, "HARD_PASSED", "HardGuard checks passed.", cancellationToken);
                    }

                    break;
                case PipelineStatuses.HardPassed:
                    state.SemanticReport = await ai.ReviewSemanticsAsync(state, cancellationToken);
                    if (state.SemanticReport.Status == "BLOCK")
                    {
                        state.Status = PipelineStatuses.BlockedAiSemantic;
                        state.CompletedAt = DateTime.UtcNow;
                        await store.SaveAsync(state, "BLOCKED", "Semantic review found blocking issues.",
                            cancellationToken);
                    }
                    else
                    {
                        state.Status = PipelineStatuses.AiPassed;
                        await store.SaveAsync(state, "AI_PASSED", "Semantic review completed.", cancellationToken);
                    }

                    break;
                case PipelineStatuses.AiPassed:
                    state.Cost = Costing.Compare(state.Baseline, state.Proposed);
                    state.Status = PipelineStatuses.Costed;
                    await store.SaveAsync(state, "COSTED", "Baseline and proposed costs were compared.",
                        cancellationToken);
                    break;
                case PipelineStatuses.Costed:
                    if (Math.Abs(state.Cost?.CostDeltaPct ?? 0m) >= state.MaterialityThresholdPct ||
                        state.SemanticReport?.Status == "WARN")
                    {
                        state.InvestigationReport = await ai.InvestigateAsync(state, cancellationToken);
                        state.Status = PipelineStatuses.Investigated;
                        await store.SaveAsync(state, "INVESTIGATED", "Variance investigation completed.",
                            cancellationToken);
                    }
                    else
                    {
                        state.Status = PipelineStatuses.AwaitingFinance;
                        await store.SaveAsync(state, "AWAITING_FINANCE",
                            "Pipeline processing completed; finance review is ready.", cancellationToken);
                    }

                    break;
                case PipelineStatuses.Investigated:
                    state.Status = PipelineStatuses.AwaitingFinance;
                    await store.SaveAsync(state, "AWAITING_FINANCE",
                        "Pipeline processing completed; finance review is ready.", cancellationToken);
                    break;
                default:
                    return false;
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Pipeline processing failed for {SubmissionId} at stage {Stage}",
                state.SubmissionId, previousStatus);
            state.Status = PipelineStatuses.Failed;
            state.Error = "Pipeline processing failed. Please contact an administrator.";
            state.CompletedAt = DateTime.UtcNow;
            await store.SaveAsync(state, "FAILED", state.Error, cancellationToken);
        }

        return true;
    }
}

public sealed record BomMutationResult(BomNode? Proposed, string? Error, IReadOnlyList<string> Mutations);

public static class BomMutator
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    public static BomMutationResult Mutate(BomNode baseline)
    {
        if (HardGuard.CheckSingle(baseline).Count > 0) return new(null, "Baseline BOM does not pass HardGuard.", []);
        var proposed = JsonSerializer.Deserialize<BomNode>(JsonSerializer.Serialize(baseline, Options), Options)!;
        var nodes = Flatten(proposed).ToArray();
        var candidates = new List<(string Name, Action Apply)>();
        foreach (var node in nodes)
        {
            if (node.Type == "BUY")
                candidates.Add(("purchased_price_adjusted",
                    () => node.UnitPrice = (node.UnitPrice ?? 0m) * 1.05m + 0.01m));
            if (node.Type == "MAKE" && node.RoutingSteps?.Count > 0)
                candidates.Add(("routing_time_increased",
                    () => node.RoutingSteps[0].RunTimeMin = (node.RoutingSteps[0].RunTimeMin ?? 0m) * 1.1m + 0.1m));
            if (node.Warehouse is not null)
                candidates.Add(("warehouse_dwell_increased",
                    () => node.Warehouse.StorageDays = (node.Warehouse.StorageDays ?? 0m) + 3m));
            if (node.Logistics is not null)
                candidates.Add(("freight_cost_increased",
                    () => node.Logistics.FreightCostPerShipment =
                        (node.Logistics.FreightCostPerShipment ?? 0m) * 1.15m + 1m));
        }

        if (candidates.Count == 0) return new(null, "No eligible mutation was found for this BOM.", []);
        var mutationCount = Math.Min(Random.Shared.Next(1, 3), candidates.Count);
        var selected = candidates.OrderBy(_ => Random.Shared.Next()).Take(mutationCount).ToArray();
        foreach (var mutation in selected) mutation.Apply();
        return new(proposed, null, selected.Select(mutation => mutation.Name).ToArray());
    }

    private static IEnumerable<BomNode> Flatten(BomNode root)
    {
        var pending = new Stack<BomNode>();
        pending.Push(root);
        while (pending.TryPop(out var node))
        {
            yield return node;
            foreach (var child in node.Children ?? []) pending.Push(child);
        }
    }
}