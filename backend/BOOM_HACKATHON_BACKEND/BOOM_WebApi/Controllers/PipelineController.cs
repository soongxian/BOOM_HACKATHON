using System.Globalization;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using BOOM_PIPELINE.UseCase;
using Microsoft.AspNetCore.Mvc;

namespace BOOM_WebApi.Controllers;

[ApiController]
[Route("api")]
public sealed class PipelineController(
    PipelineService pipeline,
    PipelineWakeup wakeup,
    IConfiguration configuration,
    ILogger<PipelineController> logger) : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
        { PropertyNameCaseInsensitive = true };

    private const long MaxRequestBytes = 4_200_000;
    private const long MaxCsvFileBytes = 2_000_000;

    [HttpGet("health")]
    public IActionResult Health()
    {
        var openAi = !string.IsNullOrWhiteSpace(configuration["OPENAI_API_KEY"] ?? configuration["OpenAI:ApiKey"]);
        var gemini = !string.IsNullOrWhiteSpace(configuration["GEMINI_API_KEY"] ?? configuration["Gemini:ApiKey"]);
        var provider = openAi ? "OpenAI" : gemini ? "Gemini" : "none";
        var model = openAi ? configuration["OpenAI:Model"] ?? "gpt-6.1-terra" :
            gemini ? configuration["Gemini:Model"] ?? "gemini-2.5-flash" : null;
        return Ok(new
        {
            status = "ok", ai_provider = provider, ai_model = model,
            openai_key_configured = openAi, gemini_key_configured = gemini,
            mock_fallback_enabled =
                openAi
                    ? IsEnabled(configuration["OpenAI:UseMockFallback"])
                    : gemini && IsEnabled(configuration["Gemini:UseMockFallback"])
        });
    }

    [HttpGet("scenarios")]
    public async Task<IActionResult> Scenarios(CancellationToken cancellationToken)
    {
        var path = Path.Combine(AppContext.BaseDirectory, "Data", "scenarios.json");
        var json = await System.IO.File.ReadAllTextAsync(path, cancellationToken);
        var scenarios = JsonNode.Parse(json)?.AsArray();
        if (scenarios is null) return StatusCode(StatusCodes.Status500InternalServerError);
        foreach (var scenario in scenarios.OfType<JsonObject>())
        {
            NormalizeBom(scenario["baseline"] as JsonObject);
            NormalizeBom(scenario["proposed"] as JsonObject);
        }
        return Ok(new { scenarios });
    }

    [HttpPost("scenarios/mutate")]
    [RequestSizeLimit(MaxRequestBytes)]
    public async Task<IActionResult> MutateScenario(CancellationToken cancellationToken)
    {
        try
        {
            using var document = await JsonDocument.ParseAsync(Request.Body, cancellationToken: cancellationToken);
            var root = document.RootElement;
            var baselineElement =
                root.ValueKind == JsonValueKind.Object && root.TryGetProperty("baseline", out var wrapped)
                    ? wrapped
                    : root;
            var baseline = baselineElement.Deserialize<BomNode>(JsonOptions);
            if (baseline is null) return BadRequest(new { error = "A baseline BOM is required." });
            var findings = HardGuard.CheckSingle(baseline);
            if (findings.Count > 0) return BadRequest(new { error = "Baseline BOM failed validation.", findings });
            var result = BomMutator.Mutate(baseline);
            if (result.Error is not null) return BadRequest(new { error = result.Error });
            return Ok(new { baseline, proposed = result.Proposed, mutations = result.Mutations });
        }
        catch (JsonException)
        {
            return BadRequest(new { error = "Request body must contain valid JSON." });
        }
    }

    [HttpPost("submissions")]
    [RequestSizeLimit(MaxRequestBytes)]
    public async Task<IActionResult> CreateSubmission(CancellationToken cancellationToken)
    {
        try
        {
            SubmissionRequest request;
            if (Request.ContentType?.StartsWith("multipart/form-data", StringComparison.OrdinalIgnoreCase) == true &&
                Request.HasFormContentType)
            {
                var form = await Request.ReadFormAsync(cancellationToken);
                var baselineFile = form.Files.GetFile("baseline");
                var proposedFile = form.Files.GetFile("proposed");
                if (baselineFile is null || proposedFile is null || baselineFile.Length == 0 ||
                    proposedFile.Length == 0)
                    return BadRequest(new
                        { error = "Multipart requests require nonempty baseline and proposed CSV files." });
                if (baselineFile.Length > MaxCsvFileBytes || proposedFile.Length > MaxCsvFileBytes)
                    return BadRequest(new { error = "Each CSV file must be no larger than 2 MB." });
                await using var baselineStream = baselineFile.OpenReadStream();
                await using var proposedStream = proposedFile.OpenReadStream();
                request = new SubmissionRequest
                {
                    Baseline = await CsvImport.ParseAsync(baselineStream, cancellationToken),
                    Proposed = await CsvImport.ParseAsync(proposedStream, cancellationToken),
                    SubmittedBy = form["submitted_by"], Title = form["title"], Department = form["department"],
                    ChangeNotes = form["change_notes"],
                    MaterialityThresholdPct = ParseDecimal(form["materiality_threshold_pct"])
                };
            }
            else if (Request.ContentType?.StartsWith("application/json", StringComparison.OrdinalIgnoreCase) == true)
            {
                request = await JsonSerializer.DeserializeAsync<SubmissionRequest>(Request.Body, JsonOptions,
                              cancellationToken)
                          ?? throw new JsonException("Request body is empty.");
            }
            else
                return StatusCode(StatusCodes.Status415UnsupportedMediaType,
                    new { error = "Content-Type must be application/json or multipart/form-data." });

            var outcome = await pipeline.CreateAsync(request, cancellationToken);
            if (outcome.Kind == "invalid") return BadRequest(new { error = outcome.Message });
            wakeup.Signal();
            var id = outcome.State!.SubmissionId;
            var wsScheme = string.Equals(Request.Scheme, "https", StringComparison.OrdinalIgnoreCase) ? "wss" : "ws";
            var wsUrl = $"{wsScheme}://{Request.Host}{Request.PathBase}/ws/pipeline/{id:D}";
            Response.Headers["Location"] = $"/api/submissions/{id:D}";
            return Accepted(new { submission_id = id, ws_url = wsUrl });
        }
        catch (JsonException)
        {
            return BadRequest(new { error = "Request body must contain valid JSON matching the submission contract." });
        }
        catch (Exception exception) when (exception is FormatException or IOException or OverflowException)
        {
            return BadRequest(new { error = exception.Message });
        }
    }

    [HttpGet("submissions/{id:guid}")]
    public async Task<IActionResult> GetSubmission(Guid id, CancellationToken cancellationToken)
    {
        var state = await pipeline.GetAsync(id, cancellationToken);
        return state is null ? NotFound() : Ok(ToResponse(state));
    }

    [HttpPost("submissions/{id:guid}/decision")]
    public async Task<IActionResult> Decide(Guid id, [FromBody] DecisionRequest? request,
        CancellationToken cancellationToken)
    {
        if (request is null) return BadRequest(new { error = "A decision body is required." });
        var outcome = await pipeline.DecideAsync(id, request, cancellationToken);
        return outcome.Kind switch
        {
            "success" => Ok(ToResponse(outcome.State!)),
            "invalid" => BadRequest(new { error = outcome.Message }),
            "not_found" => NotFound(),
            "conflict" => Conflict(new
            {
                error = outcome.Message,
                submission = outcome.State is null ? null : ToResponse(outcome.State)
            }),
            _ => StatusCode(StatusCodes.Status500InternalServerError)
        };
    }

    [HttpGet("audit-logs")]
    public async Task<IActionResult> AuditLogs(CancellationToken cancellationToken)
    {
        var records = await pipeline.GetAuditLogsAsync(cancellationToken);
        return Ok(records.Select(record => new
        {
            audit_id = record.Id, submission_id = record.SubmissionId, reviewer_name = record.ReviewerName,
            decision = record.Decision, comment = record.Comment, delta = record.SnapshotDelta,
            decided_at = record.DecidedAt
        }));
    }

    [HttpGet("/ws/pipeline/{id:guid}")]
    public async Task StreamPipeline(Guid id, CancellationToken cancellationToken)
    {
        if (!HttpContext.WebSockets.IsWebSocketRequest)
        {
            Response.StatusCode = StatusCodes.Status400BadRequest;
            return;
        }

        if (await pipeline.GetAsync(id, cancellationToken) is null)
        {
            Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        using var socket = await HttpContext.WebSockets.AcceptWebSocketAsync();
        long lastEventId = 0;
        try
        {
            while (socket.State == WebSocketState.Open && !cancellationToken.IsCancellationRequested)
            {
                var events = await pipeline.GetEventsAfterAsync(id, lastEventId, cancellationToken);
                if (events.Count > 0)
                {
                    lastEventId = events[events.Count - 1].Id;
                    var latest = await pipeline.GetAsync(id, cancellationToken);
                    if (latest is null) break;
                    var bytes = JsonSerializer.SerializeToUtf8Bytes(new { snapshot = ToResponse(latest) }, JsonOptions);
                    await socket.SendAsync(bytes, WebSocketMessageType.Text, true, cancellationToken);
                }

                var state = await pipeline.GetAsync(id, cancellationToken);
                if (state is null || IsTerminal(state.Status)) break;
                await Task.Delay(TimeSpan.FromMilliseconds(500), cancellationToken);
            }

            if (socket.State == WebSocketState.Open)
                await socket.CloseAsync(WebSocketCloseStatus.NormalClosure, "Pipeline stream complete",
                    cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { }
        catch (WebSocketException exception)
        {
            logger.LogInformation("Pipeline WebSocket client disconnected for {SubmissionId}: {FailureType}", id,
                exception.GetType().Name);
        }
    }

    private static bool IsEnabled(string? value) => bool.TryParse(value, out var enabled) && enabled;

    private static void NormalizeBom(JsonObject? node)
    {
        if (node is null) return;
        if (node["children"] is not JsonArray children) node["children"] = children = [];
        if (node["routing_steps"] is not JsonArray) node["routing_steps"] = new JsonArray();
        foreach (var child in children.OfType<JsonObject>()) NormalizeBom(child);
    }

    private static object ToResponse(SubmissionState state) => new
    {
        submission_id = state.SubmissionId,
        status = state.Status switch
        {
            "FINANCE_APPROVED" => "APPROVED",
            "FINANCE_REJECTED" => "REJECTED",
            _ => state.Status
        },
        request = new
        {
            baseline = state.Baseline,
            proposed = state.Proposed,
            submitted_by = state.SubmittedBy,
            title = state.Title,
            department = state.Department,
            change_notes = state.ChangeNotes,
            materiality_threshold_pct = state.MaterialityThresholdPct,
            use_cached_ai = state.UseCachedAi
        },
        created_at = state.CreatedAt,
        completed_at = state.CompletedAt,
        hard_rule_violations = state.HardRuleViolations,
        ai_semantic_result = state.SemanticReport is null ? null : new
        {
            status = state.SemanticReport.Status,
            findings = state.SemanticReport.Findings,
            cached = state.SemanticReport.UsedFallbackMock
        },
        variance = state.Cost,
        ai_variance_report = state.InvestigationReport is null ? null : new
        {
            risk_level = state.InvestigationReport.RiskLevel,
            executive_summary = state.InvestigationReport.ExecutiveSummary,
            root_causes = state.InvestigationReport.RootCauses,
            recommended_action = state.InvestigationReport.RecommendedAction,
            follow_up_questions = state.InvestigationReport.FollowUpQuestions,
            value_suggestions = state.InvestigationReport.ValueSuggestions,
            cached = state.InvestigationReport.UsedFallbackMock
        },
        decision = state.Decision,
        error = state.Error
    };

    private static decimal? ParseDecimal(string? value) => string.IsNullOrWhiteSpace(value)
        ? null
        : decimal.Parse(value, NumberStyles.Number,
            CultureInfo.InvariantCulture);

    private static bool IsTerminal(string status) => status is PipelineStatuses.BlockedHardRule
        or PipelineStatuses.BlockedAiSemantic or PipelineStatuses.Failed or "FINANCE_APPROVED" or "FINANCE_REJECTED";
}
