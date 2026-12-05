using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace DatabaseContext;

public sealed class MainDatabaseContext(DbContextOptions<MainDatabaseContext> options) : DbContext(options)
{
    public DbSet<PART> PARTS => Set<PART>();
    public DbSet<BOM_ITEM> BOM_ITEMS => Set<BOM_ITEM>();
    public DbSet<ROUTING_STEP> ROUTING_STEPS => Set<ROUTING_STEP>();
    public DbSet<SUBMISSION> SUBMISSIONS => Set<SUBMISSION>();
    public DbSet<GUARD_FINDING> GUARD_FINDINGS => Set<GUARD_FINDING>();
    public DbSet<COST_CALCULATION> COST_CALCULATIONS => Set<COST_CALCULATION>();
    public DbSet<AI_VARIANCE_REPORT> AI_VARIANCE_REPORTS => Set<AI_VARIANCE_REPORT>();
    public DbSet<AUDIT_LOG> AUDIT_LOGS => Set<AUDIT_LOG>();
    public DbSet<PIPELINE_SUBMISSION> PIPELINE_SUBMISSIONS => Set<PIPELINE_SUBMISSION>();
    public DbSet<PIPELINE_EVENT> PIPELINE_EVENTS => Set<PIPELINE_EVENT>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<PART>(entity =>
        {
            entity.ToTable("PARTS");
            entity.HasKey(x => x.PART_ID);
            entity.Property(x => x.NAME).HasMaxLength(150).IsRequired();
            entity.Property(x => x.PART_TYPE).HasMaxLength(10).IsRequired();
            entity.Property(x => x.UOM).HasMaxLength(10).IsRequired();
            entity.Property(x => x.CURRENT_REVISION).HasMaxLength(20).IsRequired();
            entity.Property(x => x.UNIT_PRICE).HasPrecision(18, 6);
            entity.Property(x => x.CURRENT_STANDARD_COST).HasPrecision(18, 6);
        });
        modelBuilder.Entity<BOM_ITEM>(entity =>
        {
            entity.ToTable("BOM_ITEMS");
            entity.HasKey(x => x.ID);
            entity.HasIndex(x => new { x.PARENT_PART_ID, x.CHILD_PART_ID, x.REVISION }).IsUnique();
            entity.Property(x => x.REVISION).HasMaxLength(20).IsRequired();
            entity.Property(x => x.QTY_PER).HasPrecision(18, 6);
            entity.Property(x => x.SCRAP_RATE).HasPrecision(6, 4);
        });
        modelBuilder.Entity<ROUTING_STEP>(entity =>
        {
            entity.ToTable("ROUTING_STEPS");
            entity.HasKey(x => x.ID);
            entity.HasIndex(x => new { x.PART_ID, x.REVISION, x.OP_SEQ }).IsUnique();
            entity.Property(x => x.REVISION).HasMaxLength(20).IsRequired();
            entity.Property(x => x.OPERATION_NAME).HasMaxLength(120).IsRequired();
            entity.Property(x => x.SETUP_TIME_MIN).HasPrecision(10, 2);
            entity.Property(x => x.RUN_TIME_MIN).HasPrecision(10, 2);
            entity.Property(x => x.MACHINE_TIME_MIN).HasPrecision(10, 2);
            entity.Property(x => x.LABOR_RATE_PER_HR).HasPrecision(18, 4);
            entity.Property(x => x.MACHINE_RATE_PER_HR).HasPrecision(18, 4);
        });
        modelBuilder.Entity<SUBMISSION>(entity =>
        {
            entity.ToTable("SUBMISSIONS");
            entity.HasKey(x => x.SUBMISSION_ID);
            entity.Property(x => x.BASELINE_REVISION).HasMaxLength(20).IsRequired();
            entity.Property(x => x.PROPOSED_REVISION).HasMaxLength(20).IsRequired();
            entity.Property(x => x.SUBMITTED_BY).HasMaxLength(100).IsRequired();
            entity.Property(x => x.SOURCE_TYPE).HasMaxLength(20).IsRequired();
            entity.Property(x => x.PROPOSED_PAYLOAD_JSON).HasColumnType("text");
            entity.Property(x => x.STATUS).HasMaxLength(30).IsRequired();
            entity.Property(x => x.MATERIALITY_THRESHOLD_PCT).HasPrecision(5, 2);
        });
        modelBuilder.Entity<GUARD_FINDING>(entity =>
        {
            entity.ToTable("GUARD_FINDINGS");
            entity.HasKey(x => x.ID);
            entity.Property(x => x.SOURCE).HasMaxLength(20).IsRequired();
            entity.Property(x => x.RULE_CODE).HasMaxLength(30).IsRequired();
            entity.Property(x => x.SEVERITY).HasMaxLength(10).IsRequired();
            entity.Property(x => x.FIELD_PATH).HasMaxLength(200).IsRequired();
            entity.Property(x => x.MESSAGE).HasMaxLength(500).IsRequired();
            entity.Property(x => x.SUGGESTED_FIX).HasMaxLength(500);
        });
        modelBuilder.Entity<COST_CALCULATION>(entity =>
        {
            entity.ToTable("COST_CALCULATIONS");
            entity.HasKey(x => x.ID);
            entity.HasIndex(x => x.SUBMISSION_ID).IsUnique();
            entity.Property(x => x.OLD_STANDARD_COST).HasPrecision(18, 6);
            entity.Property(x => x.NEW_STANDARD_COST).HasPrecision(18, 6);
            entity.Property(x => x.COST_DELTA).HasPrecision(18, 6);
            entity.Property(x => x.COST_DELTA_PCT).HasPrecision(10, 4);
            entity.Property(x => x.PRICE_VARIANCE).HasPrecision(18, 6);
            entity.Property(x => x.USAGE_SCRAP_VARIANCE).HasPrecision(18, 6);
            entity.Property(x => x.ROUTING_VARIANCE).HasPrecision(18, 6);
            entity.Property(x => x.STRUCTURAL_VARIANCE).HasPrecision(18, 6);
            entity.Property(x => x.RECONCILIATION_RESIDUAL).HasPrecision(18, 6);
            entity.Property(x => x.LINE_BREAKDOWN_JSON).HasColumnType("text");
        });
        modelBuilder.Entity<AI_VARIANCE_REPORT>(entity =>
        {
            entity.ToTable("AI_VARIANCE_REPORTS");
            entity.HasKey(x => x.ID);
            entity.HasIndex(x => x.SUBMISSION_ID).IsUnique();
            entity.Property(x => x.RISK_LEVEL).HasMaxLength(10).IsRequired();
            entity.Property(x => x.EXECUTIVE_SUMMARY).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.RECOMMENDED_ACTION).HasMaxLength(30).IsRequired();
            entity.Property(x => x.ROOT_CAUSES_JSON).HasColumnType("text");
            entity.Property(x => x.FOLLOW_UP_QUESTIONS_JSON).HasColumnType("text");
        });
        modelBuilder.Entity<AUDIT_LOG>(entity =>
        {
            entity.ToTable("AUDIT_LOGS");
            entity.HasKey(x => x.ID);
            entity.Property(x => x.REVIEWER_NAME).HasMaxLength(100).IsRequired();
            entity.Property(x => x.DECISION).HasMaxLength(20).IsRequired();
            entity.Property(x => x.COMMENT).HasMaxLength(1000);
            entity.Property(x => x.SNAPSHOT_DELTA).HasPrecision(18, 6);
        });
        modelBuilder.Entity<PIPELINE_SUBMISSION>(entity =>
        {
            entity.ToTable("PIPELINE_SUBMISSIONS");
            entity.HasKey(x => x.ID);
            entity.Property(x => x.ID).HasColumnName("Id");
            entity.Property(x => x.STATUS).HasColumnName("Status").HasMaxLength(30).IsRequired();
            entity.Property(x => x.STATE_JSON).HasColumnName("StateJson").HasColumnType("text").IsRequired();
            entity.Property(x => x.CREATED_AT).HasColumnName("CreatedAt");
            entity.Property(x => x.VERSION).HasColumnName("Version").HasColumnType("xid").IsConcurrencyToken();
            entity.HasIndex(x => new { x.STATUS, x.CREATED_AT });
        });
        modelBuilder.Entity<PIPELINE_EVENT>(entity =>
        {
            entity.ToTable("PIPELINE_EVENTS");
            entity.HasKey(x => x.ID);
            entity.Property(x => x.ID).HasColumnName("Id").ValueGeneratedOnAdd();
            entity.Property(x => x.SUBMISSION_ID).HasColumnName("SubmissionId");
            entity.Property(x => x.EVENT_JSON).HasColumnName("EventJson").HasColumnType("text").IsRequired();
            entity.HasIndex(x => new { x.SUBMISSION_ID, x.ID });
            entity.HasOne(x => x.SUBMISSION).WithMany(x => x.EVENTS).HasForeignKey(x => x.SUBMISSION_ID)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}