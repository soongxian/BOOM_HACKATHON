namespace BOOM_HACKATHON_BACKEND.Domain.Entities;

public sealed class PART
{
    public Guid PART_ID { get; set; }
    public string NAME { get; set; } = string.Empty;
    public string PART_TYPE { get; set; } = string.Empty;
    public string UOM { get; set; } = string.Empty;
    public string CURRENT_REVISION { get; set; } = string.Empty;
    public int STANDARD_LOT_SIZE { get; set; }
    public decimal? UNIT_PRICE { get; set; }
    public decimal CURRENT_STANDARD_COST { get; set; }
    public DateTime UPDATED_AT { get; set; }
}

public sealed class BOM_ITEM
{
    public Guid ID { get; set; }
    public Guid PARENT_PART_ID { get; set; }
    public Guid CHILD_PART_ID { get; set; }
    public string REVISION { get; set; } = string.Empty;
    public decimal QTY_PER { get; set; }
    public decimal SCRAP_RATE { get; set; }
}

public sealed class ROUTING_STEP
{
    public long ID { get; set; }
    public string PART_ID { get; set; } = string.Empty;
    public string REVISION { get; set; } = string.Empty;
    public int OP_SEQ { get; set; }
    public string OPERATION_NAME { get; set; } = string.Empty;
    public decimal SETUP_TIME_MIN { get; set; }
    public decimal RUN_TIME_MIN { get; set; }
    public decimal MACHINE_TIME_MIN { get; set; }
    public decimal LABOR_RATE_PER_HR { get; set; }
    public decimal MACHINE_RATE_PER_HR { get; set; }
}

public sealed class SUBMISSION
{
    public Guid SUBMISSION_ID { get; set; }
    public Guid ROOT_PART_ID { get; set; }
    public string BASELINE_REVISION { get; set; } = string.Empty;
    public string PROPOSED_REVISION { get; set; } = string.Empty;
    public string SUBMITTED_BY { get; set; } = string.Empty;
    public string SOURCE_TYPE { get; set; } = string.Empty;
    public string PROPOSED_PAYLOAD_JSON { get; set; } = string.Empty;
    public string STATUS { get; set; } = string.Empty;
    public decimal MATERIALITY_THRESHOLD_PCT { get; set; }
    public DateTime CREATED_AT { get; set; }
    public DateTime? COMPLETED_AT { get; set; }
}

public sealed class GUARD_FINDING
{
    public Guid ID { get; set; }
    public Guid SUBMISSION_ID { get; set; }
    public string SOURCE { get; set; } = string.Empty;
    public string RULE_CODE { get; set; } = string.Empty;
    public string SEVERITY { get; set; } = string.Empty;
    public string FIELD_PATH { get; set; } = string.Empty;
    public string MESSAGE { get; set; } = string.Empty;
    public string? SUGGESTED_FIX { get; set; }
}

public sealed class COST_CALCULATION
{
    public Guid ID { get; set; }
    public Guid SUBMISSION_ID { get; set; }
    public decimal OLD_STANDARD_COST { get; set; }
    public decimal NEW_STANDARD_COST { get; set; }
    public decimal COST_DELTA { get; set; }
    public decimal COST_DELTA_PCT { get; set; }
    public decimal PRICE_VARIANCE { get; set; }
    public decimal USAGE_SCRAP_VARIANCE { get; set; }
    public decimal ROUTING_VARIANCE { get; set; }
    public decimal STRUCTURAL_VARIANCE { get; set; }
    public decimal RECONCILIATION_RESIDUAL { get; set; }
    public string LINE_BREAKDOWN_JSON { get; set; } = string.Empty;
}

public sealed class AI_VARIANCE_REPORT
{
    public Guid ID { get; set; }
    public Guid SUBMISSION_ID { get; set; }
    public string RISK_LEVEL { get; set; } = string.Empty;
    public string EXECUTIVE_SUMMARY { get; set; } = string.Empty;
    public string ROOT_CAUSES_JSON { get; set; } = string.Empty;
    public string RECOMMENDED_ACTION { get; set; } = string.Empty;
    public string FOLLOW_UP_QUESTIONS_JSON { get; set; } = string.Empty;
    public bool USED_FALLBACK_MOCK { get; set; }
    public DateTime CREATED_AT { get; set; }
}

public sealed class AUDIT_LOG
{
    public Guid ID { get; set; }
    public Guid SUBMISSION_ID { get; set; }
    public string REVIEWER_NAME { get; set; } = string.Empty;
    public string DECISION { get; set; } = string.Empty;
    public string? COMMENT { get; set; }
    public decimal SNAPSHOT_DELTA { get; set; }
    public DateTime DECIDED_AT { get; set; }
}
