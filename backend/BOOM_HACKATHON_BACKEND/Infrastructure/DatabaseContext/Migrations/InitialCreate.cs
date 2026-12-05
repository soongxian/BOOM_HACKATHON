using BOOM_HACKATHON_BACKEND.Infrastructure;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

namespace BOOM_HACKATHON_BACKEND.Infrastructure.Migrations;

[DbContext(typeof(MainDatabaseContext))]
[Migration("20261205000100_InitialCreate")]
public sealed class InitialCreate : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable("PARTS", table => new
        {
            PART_ID = table.Column<Guid>(type: "uuid", nullable: false),
            NAME = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
            PART_TYPE = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
            UOM = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
            CURRENT_REVISION = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
            STANDARD_LOT_SIZE = table.Column<int>(type: "integer", nullable: false),
            UNIT_PRICE = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: true),
            CURRENT_STANDARD_COST = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false),
            UPDATED_AT = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
        }, constraints: table => table.PrimaryKey("PK_PARTS", x => x.PART_ID));

        migrationBuilder.CreateTable("BOM_ITEMS", table => new
        {
            ID = table.Column<Guid>(type: "uuid", nullable: false), PARENT_PART_ID = table.Column<Guid>(type: "uuid", nullable: false),
            CHILD_PART_ID = table.Column<Guid>(type: "uuid", nullable: false), REVISION = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
            QTY_PER = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false), SCRAP_RATE = table.Column<decimal>(type: "numeric(6,4)", precision: 6, scale: 4, nullable: false)
        }, constraints: table => table.PrimaryKey("PK_BOM_ITEMS", x => x.ID));

        migrationBuilder.CreateTable("ROUTING_STEPS", table => new
        {
            ID = table.Column<long>(type: "bigint", nullable: false).Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
            PART_ID = table.Column<string>(type: "text", nullable: false), REVISION = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
            OP_SEQ = table.Column<int>(type: "integer", nullable: false), OPERATION_NAME = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
            SETUP_TIME_MIN = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
            RUN_TIME_MIN = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
            MACHINE_TIME_MIN = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
            LABOR_RATE_PER_HR = table.Column<decimal>(type: "numeric(18,4)", precision: 18, scale: 4, nullable: false),
            MACHINE_RATE_PER_HR = table.Column<decimal>(type: "numeric(18,4)", precision: 18, scale: 4, nullable: false)
        }, constraints: table => table.PrimaryKey("PK_ROUTING_STEPS", x => x.ID));

        migrationBuilder.CreateTable("SUBMISSIONS", table => new
        {
            SUBMISSION_ID = table.Column<Guid>(type: "uuid", nullable: false), ROOT_PART_ID = table.Column<Guid>(type: "uuid", nullable: false),
            BASELINE_REVISION = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
            PROPOSED_REVISION = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
            SUBMITTED_BY = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
            SOURCE_TYPE = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
            PROPOSED_PAYLOAD_JSON = table.Column<string>(type: "text", nullable: false),
            STATUS = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
            MATERIALITY_THRESHOLD_PCT = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
            CREATED_AT = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
            COMPLETED_AT = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
        }, constraints: table => table.PrimaryKey("PK_SUBMISSIONS", x => x.SUBMISSION_ID));

        migrationBuilder.CreateTable("GUARD_FINDINGS", table => new
        {
            ID = table.Column<Guid>(type: "uuid", nullable: false), SUBMISSION_ID = table.Column<Guid>(type: "uuid", nullable: false),
            SOURCE = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false), RULE_CODE = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
            SEVERITY = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false), FIELD_PATH = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
            MESSAGE = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false), SUGGESTED_FIX = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true)
        }, constraints: table => table.PrimaryKey("PK_GUARD_FINDINGS", x => x.ID));

        migrationBuilder.CreateTable("COST_CALCULATIONS", table => new
        {
            ID = table.Column<Guid>(type: "uuid", nullable: false), SUBMISSION_ID = table.Column<Guid>(type: "uuid", nullable: false),
            OLD_STANDARD_COST = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false), NEW_STANDARD_COST = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false),
            COST_DELTA = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false), COST_DELTA_PCT = table.Column<decimal>(type: "numeric(10,4)", precision: 10, scale: 4, nullable: false),
            PRICE_VARIANCE = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false), USAGE_SCRAP_VARIANCE = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false),
            ROUTING_VARIANCE = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false), STRUCTURAL_VARIANCE = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false),
            RECONCILIATION_RESIDUAL = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false), LINE_BREAKDOWN_JSON = table.Column<string>(type: "text", nullable: false)
        }, constraints: table => table.PrimaryKey("PK_COST_CALCULATIONS", x => x.ID));

        migrationBuilder.CreateTable("AI_VARIANCE_REPORTS", table => new
        {
            ID = table.Column<Guid>(type: "uuid", nullable: false), SUBMISSION_ID = table.Column<Guid>(type: "uuid", nullable: false),
            RISK_LEVEL = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
            EXECUTIVE_SUMMARY = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
            ROOT_CAUSES_JSON = table.Column<string>(type: "text", nullable: false), RECOMMENDED_ACTION = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
            FOLLOW_UP_QUESTIONS_JSON = table.Column<string>(type: "text", nullable: false), USED_FALLBACK_MOCK = table.Column<bool>(type: "boolean", nullable: false),
            CREATED_AT = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
        }, constraints: table => table.PrimaryKey("PK_AI_VARIANCE_REPORTS", x => x.ID));

        migrationBuilder.CreateTable("AUDIT_LOGS", table => new
        {
            ID = table.Column<Guid>(type: "uuid", nullable: false), SUBMISSION_ID = table.Column<Guid>(type: "uuid", nullable: false),
            REVIEWER_NAME = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
            DECISION = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false), COMMENT = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
            SNAPSHOT_DELTA = table.Column<decimal>(type: "numeric(18,6)", precision: 18, scale: 6, nullable: false), DECIDED_AT = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
        }, constraints: table => table.PrimaryKey("PK_AUDIT_LOGS", x => x.ID));

        migrationBuilder.CreateTable("PIPELINE_SUBMISSIONS", table => new
        {
            Id = table.Column<Guid>(type: "uuid", nullable: false), Status = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
            StateJson = table.Column<string>(type: "text", nullable: false), CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
            Version = table.Column<uint>(type: "xid", nullable: false)
        }, constraints: table => table.PrimaryKey("PK_PIPELINE_SUBMISSIONS", x => x.Id));

        migrationBuilder.CreateTable("PIPELINE_EVENTS", table => new
        {
            Id = table.Column<long>(type: "bigint", nullable: false).Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
            SubmissionId = table.Column<Guid>(type: "uuid", nullable: false), EventJson = table.Column<string>(type: "text", nullable: false)
        }, constraints: table =>
        {
            table.PrimaryKey("PK_PIPELINE_EVENTS", x => x.Id);
            table.ForeignKey("FK_PIPELINE_EVENTS_PIPELINE_SUBMISSIONS_SubmissionId", x => x.SubmissionId, "PIPELINE_SUBMISSIONS", "Id", onDelete: ReferentialAction.Cascade);
        });

        migrationBuilder.CreateIndex("IX_BOM_ITEMS_PARENT_PART_ID_CHILD_PART_ID_REVISION", "BOM_ITEMS", new[] { "PARENT_PART_ID", "CHILD_PART_ID", "REVISION" }, unique: true);
        migrationBuilder.CreateIndex("IX_ROUTING_STEPS_PART_ID_REVISION_OP_SEQ", "ROUTING_STEPS", new[] { "PART_ID", "REVISION", "OP_SEQ" }, unique: true);
        migrationBuilder.CreateIndex("IX_COST_CALCULATIONS_SUBMISSION_ID", "COST_CALCULATIONS", "SUBMISSION_ID", unique: true);
        migrationBuilder.CreateIndex("IX_AI_VARIANCE_REPORTS_SUBMISSION_ID", "AI_VARIANCE_REPORTS", "SUBMISSION_ID", unique: true);
        migrationBuilder.CreateIndex("IX_PIPELINE_SUBMISSIONS_STATUS_CREATED_AT", "PIPELINE_SUBMISSIONS", new[] { "Status", "CreatedAt" });
        migrationBuilder.CreateIndex("IX_PIPELINE_EVENTS_SUBMISSION_ID_ID", "PIPELINE_EVENTS", new[] { "SubmissionId", "Id" });
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable("AI_VARIANCE_REPORTS");
        migrationBuilder.DropTable("AUDIT_LOGS");
        migrationBuilder.DropTable("BOM_ITEMS");
        migrationBuilder.DropTable("COST_CALCULATIONS");
        migrationBuilder.DropTable("GUARD_FINDINGS");
        migrationBuilder.DropTable("PARTS");
        migrationBuilder.DropTable("ROUTING_STEPS");
        migrationBuilder.DropTable("SUBMISSIONS");
        migrationBuilder.DropTable("PIPELINE_EVENTS");
        migrationBuilder.DropTable("PIPELINE_SUBMISSIONS");
    }
}
