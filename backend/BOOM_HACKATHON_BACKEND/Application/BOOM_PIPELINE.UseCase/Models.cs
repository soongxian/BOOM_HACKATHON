using System.Text.Json.Serialization;

namespace BOOM_PIPELINE.UseCase;

public static class PipelineStatuses
{
    public const string Queued = "QUEUED";
    public const string HardPassed = "HARD_PASSED";
    public const string AiPassed = "AI_PASSED";
    public const string Costed = "COSTED";
    public const string Investigated = "INVESTIGATED";
    public const string AwaitingFinance = "AWAITING_FINANCE";
    public const string BlockedHardRule = "BLOCKED_HARD_RULE";
    public const string BlockedAiSemantic = "BLOCKED_AI_SEMANTIC";
    public const string Failed = "FAILED";
}

public sealed class BomNode
{
    [JsonPropertyName("part_id")] public string? PartId { get; set; }
    [JsonPropertyName("part_name")] public string? PartName { get; set; }
    [JsonPropertyName("revision")] public string? Revision { get; set; }
    [JsonPropertyName("type")] public string? Type { get; set; }
    [JsonPropertyName("uom")] public string? Uom { get; set; }
    [JsonPropertyName("qty_per")] public decimal? QtyPer { get; set; }
    [JsonPropertyName("scrap_rate")] public decimal? ScrapRate { get; set; }
    [JsonPropertyName("unit_price")] public decimal? UnitPrice { get; set; }

    [JsonPropertyName("standard_lot_size")]
    public int? StandardLotSize { get; set; }

    [JsonPropertyName("material_spec")] public string? MaterialSpec { get; set; }
    [JsonPropertyName("notes")] public string? Notes { get; set; }
    [JsonPropertyName("children")] public List<BomNode>? Children { get; set; } = [];
    [JsonPropertyName("routing_steps")] public List<RoutingStep>? RoutingSteps { get; set; } = [];
    [JsonPropertyName("warehouse")] public WarehouseProfile? Warehouse { get; set; }
    [JsonPropertyName("logistics")] public LogisticsProfile? Logistics { get; set; }
}

public sealed class RoutingStep
{
    [JsonPropertyName("op_seq")] public int? OpSeq { get; set; }
    [JsonPropertyName("op_name")] public string? OpName { get; set; }
    [JsonPropertyName("work_center")] public string? WorkCenter { get; set; }
    [JsonPropertyName("setup_time_min")] public decimal? SetupTimeMin { get; set; }
    [JsonPropertyName("run_time_min")] public decimal? RunTimeMin { get; set; }
    [JsonPropertyName("machine_time_min")] public decimal? MachineTimeMin { get; set; }

    [JsonPropertyName("labor_rate_per_hr")]
    public decimal? LaborRatePerHr { get; set; }

    [JsonPropertyName("machine_rate_per_hr")]
    public decimal? MachineRatePerHr { get; set; }

    [JsonPropertyName("labor_headcount")] public decimal? LaborHeadcount { get; set; }

    [JsonPropertyName("labor_overhead_pct")]
    public decimal? LaborOverheadPct { get; set; }

    [JsonPropertyName("notes")] public string? Notes { get; set; }
}

public sealed class WarehouseProfile
{
    [JsonPropertyName("storage_type")] public string? StorageType { get; set; }
    [JsonPropertyName("storage_days")] public decimal? StorageDays { get; set; }

    [JsonPropertyName("storage_rate_per_unit_month")]
    public decimal? StorageRatePerUnitMonth { get; set; }

    [JsonPropertyName("handling_cost_per_unit")]
    public decimal? HandlingCostPerUnit { get; set; }

    [JsonPropertyName("packaging_cost_per_unit")]
    public decimal? PackagingCostPerUnit { get; set; }

    [JsonPropertyName("notes")] public string? Notes { get; set; }
}

public sealed class LogisticsProfile
{
    [JsonPropertyName("freight_mode")] public string? FreightMode { get; set; }

    [JsonPropertyName("freight_cost_per_shipment")]
    public decimal? FreightCostPerShipment { get; set; }

    [JsonPropertyName("shipment_lot_size")]
    public decimal? ShipmentLotSize { get; set; }

    [JsonPropertyName("customs_duty_pct")] public decimal? CustomsDutyPct { get; set; }

    [JsonPropertyName("insurance_cost_per_unit")]
    public decimal? InsuranceCostPerUnit { get; set; }

    [JsonPropertyName("origin_region")] public string? OriginRegion { get; set; }
    [JsonPropertyName("notes")] public string? Notes { get; set; }
}

public sealed class SubmissionRequest
{
    [JsonPropertyName("baseline")] public BomNode? Baseline { get; set; }
    [JsonPropertyName("proposed")] public BomNode? Proposed { get; set; }
    [JsonPropertyName("submitted_by")] public string? SubmittedBy { get; set; }
    [JsonPropertyName("title")] public string? Title { get; set; }
    [JsonPropertyName("department")] public string? Department { get; set; }
    [JsonPropertyName("change_notes")] public string? ChangeNotes { get; set; }

    [JsonPropertyName("materiality_threshold_pct")]
    public decimal? MaterialityThresholdPct { get; set; }

    [JsonPropertyName("use_cached_ai")] public bool UseCachedAi { get; set; }
}

public sealed class GuardFinding
{
    [JsonPropertyName("rule_id")] public string RuleId { get; init; } = string.Empty;
    [JsonPropertyName("severity")] public string Severity { get; init; } = "BLOCK";
    [JsonPropertyName("field")] public string Field { get; init; } = string.Empty;
    [JsonPropertyName("message")] public string Message { get; init; } = string.Empty;
    [JsonPropertyName("entity_id")] public string? EntityId { get; init; }
    [JsonPropertyName("current_value")] public object? CurrentValue { get; init; }
    [JsonPropertyName("suggested_value")] public object? SuggestedValue { get; init; }
    [JsonPropertyName("suggested_fix")] public string? SuggestedFix { get; init; }
    [JsonPropertyName("patch")] public Dictionary<string, object?>? Patch { get; init; }
}

public sealed class CostResult
{
    [JsonPropertyName("old_standard_cost")]
    public decimal OldStandardCost { get; init; }

    [JsonPropertyName("new_standard_cost")]
    public decimal NewStandardCost { get; init; }

    [JsonPropertyName("cost_delta")] public decimal CostDelta { get; init; }
    [JsonPropertyName("cost_delta_pct")] public decimal? CostDeltaPct { get; init; }
    [JsonPropertyName("price_variance")] public decimal PriceVariance { get; init; }

    [JsonPropertyName("usage_scrap_variance")]
    public decimal UsageScrapVariance { get; init; }

    [JsonPropertyName("labor_variance")] public decimal LaborVariance { get; init; }
    [JsonPropertyName("machine_variance")] public decimal MachineVariance { get; init; }

    [JsonPropertyName("routing_rate_time_variance_total")]
    public decimal RoutingRateTimeVarianceTotal => LaborVariance + MachineVariance;

    [JsonPropertyName("warehouse_variance")]
    public decimal WarehouseVariance { get; init; }

    [JsonPropertyName("logistics_variance")]
    public decimal LogisticsVariance { get; init; }

    [JsonPropertyName("structural_variance")]
    public decimal StructuralVariance { get; init; }

    [JsonPropertyName("reconciliation_residual")]
    public decimal ReconciliationResidual { get; init; }
}

public sealed class SemanticReport
{
    [JsonPropertyName("status")] public string Status { get; set; } = "PASS";
    [JsonPropertyName("findings")] public List<SemanticFinding> Findings { get; set; } = [];

    [JsonPropertyName("used_fallback_mock")]
    public bool UsedFallbackMock { get; set; }
}

public sealed class SemanticFinding
{
    [JsonPropertyName("severity")] public string Severity { get; set; } = "WARN";
    [JsonPropertyName("entity_id")] public string? EntityId { get; set; }
    [JsonPropertyName("field")] public string? Field { get; set; }
    [JsonPropertyName("message")] public string Message { get; set; } = string.Empty;
    [JsonPropertyName("suggested_value")] public string? SuggestedValue { get; set; }
    [JsonPropertyName("patch")] public Dictionary<string, object?>? Patch { get; set; }
}

public sealed class InvestigationReport
{
    [JsonPropertyName("risk_level")] public string RiskLevel { get; set; } = "LOW";

    [JsonPropertyName("executive_summary")]
    public string ExecutiveSummary { get; set; } = string.Empty;

    [JsonPropertyName("root_causes")] public List<RootCause> RootCauses { get; set; } = [];

    [JsonPropertyName("recommended_action")]
    public string RecommendedAction { get; set; } = "APPROVE";

    [JsonPropertyName("follow_up_questions")]
    public List<string> FollowUpQuestions { get; set; } = [];

    [JsonPropertyName("value_suggestions")]
    public List<ValueSuggestion> ValueSuggestions { get; set; } = [];

    [JsonPropertyName("used_fallback_mock")]
    public bool UsedFallbackMock { get; set; }
}

public sealed class ValueSuggestion
{
    [JsonPropertyName("entity_id")] public string EntityId { get; set; } = string.Empty;
    [JsonPropertyName("field")] public string Field { get; set; } = string.Empty;
    [JsonPropertyName("current_value")] public object? CurrentValue { get; set; }
    [JsonPropertyName("suggested_value")] public object? SuggestedValue { get; set; }

    [JsonPropertyName("estimated_delta_per_unit")]
    public decimal EstimatedDeltaPerUnit { get; set; }

    [JsonPropertyName("patch")] public Dictionary<string, object?> Patch { get; set; } = [];
}

public sealed class RootCause
{
    [JsonPropertyName("entity_id")] public string EntityId { get; set; } = string.Empty;
    [JsonPropertyName("description")] public string Description { get; set; } = string.Empty;
    [JsonPropertyName("impact")] public decimal Impact { get; set; }
    [JsonPropertyName("impact_pct")] public decimal ImpactPct { get; set; }
}

public sealed class SubmissionState
{
    [JsonIgnore] public uint Version { get; set; }
    [JsonPropertyName("submission_id")] public Guid SubmissionId { get; set; }
    [JsonPropertyName("status")] public string Status { get; set; } = PipelineStatuses.Queued;
    [JsonPropertyName("baseline")] public BomNode Baseline { get; set; } = new();
    [JsonPropertyName("proposed")] public BomNode Proposed { get; set; } = new();
    [JsonPropertyName("submitted_by")] public string SubmittedBy { get; set; } = string.Empty;
    [JsonPropertyName("title")] public string? Title { get; set; }
    [JsonPropertyName("department")] public string? Department { get; set; }
    [JsonPropertyName("change_notes")] public string? ChangeNotes { get; set; }

    [JsonPropertyName("materiality_threshold_pct")]
    public decimal MaterialityThresholdPct { get; set; } = 5m;

    [JsonPropertyName("use_cached_ai")] public bool UseCachedAi { get; set; }
    [JsonPropertyName("created_at")] public DateTime CreatedAt { get; set; }
    [JsonPropertyName("completed_at")] public DateTime? CompletedAt { get; set; }

    [JsonPropertyName("hard_rule_violations")]
    public List<GuardFinding> HardRuleViolations { get; set; } = [];

    [JsonPropertyName("semantic_report")] public SemanticReport? SemanticReport { get; set; }
    [JsonPropertyName("cost")] public CostResult? Cost { get; set; }

    [JsonPropertyName("investigation_report")]
    public InvestigationReport? InvestigationReport { get; set; }

    [JsonPropertyName("decision")] public FinanceDecision? Decision { get; set; }
    [JsonPropertyName("error")] public string? Error { get; set; }
}

public sealed record PipelineEvent(long Id, Guid SubmissionId, DateTime At, string Type, string Status, string Message);

public sealed record AuditRecord(
    Guid Id,
    Guid SubmissionId,
    string ReviewerName,
    string Decision,
    string? Comment,
    decimal SnapshotDelta,
    DateTime DecidedAt)
{
    public string? Title { get; init; }
    public decimal? CostDeltaPct { get; init; }
    public string? RiskLevel { get; init; }
}

public sealed record DecisionRequest(string? Action, string? Actor, string? Comment);

public sealed record FinanceDecision(string Action, string Actor, string? Comment);

public sealed record PipelineOutcome(string Kind, SubmissionState? State = null, string? Message = null);

public sealed record ScenarioCatalog(IReadOnlyList<object> Scenarios);
