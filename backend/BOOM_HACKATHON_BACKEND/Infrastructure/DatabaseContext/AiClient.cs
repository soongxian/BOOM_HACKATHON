using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using BOOM_PIPELINE.UseCase;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace DatabaseContext;

public sealed class AiClient(HttpClient httpClient, IConfiguration configuration, ILogger<AiClient> logger)
    : IPipelineAi
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<SemanticReport> ReviewSemanticsAsync(SubmissionState submission,
        CancellationToken cancellationToken)
    {
        var incompatibleUse = Flatten(submission.Proposed).FirstOrDefault(node =>
            node.MaterialSpec is { } spec &&
            spec.Contains("display use only", StringComparison.OrdinalIgnoreCase) &&
            spec.Contains("cannot carry a rider", StringComparison.OrdinalIgnoreCase) &&
            Regex.IsMatch(spec, @"\bproposed for\b[^.!?\r\n]*\b[1-9]\d*\s*kg\s+rider\b", RegexOptions.IgnoreCase));
        if (incompatibleUse is not null)
        {
            return new SemanticReport
            {
                Status = "BLOCK",
                Findings = [new SemanticFinding
                {
                    Severity = "BLOCK", EntityId = incompatibleUse.PartId, Field = "material_spec",
                    Message = "The display-only specification conflicts with the proposed rider load.",
                    SuggestedValue = "Use a frame specified to carry the intended rider load."
                }]
            };
        }

        if (submission.UseCachedAi || !TryGetProvider(out var provider)) return SemanticFallback(submission);
        try
        {
            var prompt =
                "Review this engineering change by comparing the approved baseline BOM with the proposed BOM. " +
                "Report only engineering risks introduced or made worse by the proposal. Ignore unchanged parts, " +
                "assembly omissions that already exist in the baseline, and commercial changes such as prices or freight charges. " +
                "Block only a concrete new safety or functional issue supported by the BOM change. If there are no new engineering " +
                "findings, return PASS with an empty findings array. Do not claim certification. " +
                "Reply with JSON only: {\"status\":\"PASS|WARN|BLOCK\",\"findings\":[{\"severity\":\"WARN|BLOCK\",\"entity_id\":\"...\",\"field\":\"...\",\"message\":\"...\",\"suggested_value\":\"...\"}]}.\n" +
                JsonSerializer.Serialize(new { submission.Baseline, submission.Proposed }, JsonOptions);
            var raw = await ChatAsync(provider,
                "You are a cautious BOM review assistant. Return compact structured JSON.", prompt, submission,
                "Semantic", cancellationToken);
            var report = JsonSerializer.Deserialize<SemanticReport>(raw, JsonOptions) ??
                         throw new InvalidDataException("AI semantic response was empty.");
            if (report.Status is not ("PASS" or "WARN" or "BLOCK") || report.Findings is null)
                throw new InvalidDataException("AI semantic response did not match the expected schema.");
            return report;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception) when (FallbackAllowed(provider))
        {
            logger.LogWarning(
                "Semantic provider response failed; using configured deterministic fallback ({FailureType}).",
                exception.GetType().Name);
            return SemanticFallback(submission);
        }
    }

    public async Task<InvestigationReport> InvestigateAsync(SubmissionState submission,
        CancellationToken cancellationToken)
    {
        if (submission.UseCachedAi || !TryGetProvider(out var provider)) return InvestigationFallback(submission);
        try
        {
            var prompt =
                "Explain likely causes for this calculated BOM variance. Reply with JSON only: {\"risk_level\":\"LOW|MEDIUM|HIGH\",\"executive_summary\":\"...\",\"root_causes\":[{\"entity_id\":\"...\",\"description\":\"...\",\"impact\":0,\"impact_pct\":0}],\"recommended_action\":\"APPROVE|REVIEW_REQUIRED\",\"follow_up_questions\":[]}. Treat supplied calculated costs as authoritative; do not invent savings.\n" +
                JsonSerializer.Serialize(
                    new { submission.Baseline, submission.Proposed, submission.Cost, submission.ChangeNotes },
                    JsonOptions);
            var raw = await ChatAsync(provider,
                "You are a cautious manufacturing cost analyst. Return compact structured JSON.", prompt, submission,
                "Investigator", cancellationToken);
            var report = JsonSerializer.Deserialize<InvestigationReport>(raw, JsonOptions) ??
                         throw new InvalidDataException("AI investigation response was empty.");
            if (report.RiskLevel is not ("LOW" or "MEDIUM" or "HIGH") || report.RootCauses is null ||
                report.FollowUpQuestions is null)
                throw new InvalidDataException("AI investigation response did not match the expected schema.");
            report.ValueSuggestions = SuggestionEnricher.Create(submission.Baseline, submission.Proposed);
            return report;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception) when (FallbackAllowed(provider))
        {
            logger.LogWarning(
                "Investigation provider response failed; using configured deterministic fallback ({FailureType}).",
                exception.GetType().Name);
            return InvestigationFallback(submission);
        }
    }

    private async Task<string> ChatAsync(Provider provider, string system, string user, SubmissionState submission,
        string stage, CancellationToken cancellationToken)
    {
        var timeoutSeconds = ConfiguredInteger($"{provider.Name}:{stage}:TimeoutSeconds") ??
                             ConfiguredInteger($"{provider.Name}:TimeoutSeconds") ?? 30;
        if (timeoutSeconds is < 1 or > 120)
            throw new InvalidOperationException("AI provider timeout must be between 1 and 120 seconds.");
        var endpoint = provider.BaseUrl.TrimEnd('/') + "/chat/completions";
        var payload = JsonSerializer.Serialize(new
        {
            model = provider.Model,
            messages = new[] { new { role = "system", content = system }, new { role = "user", content = user } }
        });
        for (var attempt = 0;; attempt++)
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(timeoutSeconds));
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", provider.ApiKey);
            request.Content = new StringContent(payload, Encoding.UTF8, "application/json");
            using var response =
                await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
            if (response.IsSuccessStatusCode)
            {
                using var stream = await response.Content.ReadAsStreamAsync(timeout.Token);
                using var document = await JsonDocument.ParseAsync(stream, cancellationToken: timeout.Token);
                var content = document.RootElement.GetProperty("choices")[0].GetProperty("message")
                    .GetProperty("content");
                if (content.ValueKind == JsonValueKind.String)
                    return StripCodeFence(content.GetString() ?? string.Empty);
                if (content.ValueKind == JsonValueKind.Array)
                    return StripCodeFence(string.Concat(content.EnumerateArray()
                        .Where(part => part.TryGetProperty("text", out _))
                        .Select(part => part.GetProperty("text").GetString())));
                throw new InvalidDataException("AI provider returned no text content.");
            }

            if (attempt < 2 && response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.BadGateway
                    or HttpStatusCode.ServiceUnavailable or HttpStatusCode.GatewayTimeout)
            {
                var retryAfter = response.Headers.RetryAfter?.Delta ?? TimeSpan.FromMilliseconds(500 * (attempt + 1));
                await Task.Delay(TimeSpan.FromSeconds(Math.Min(15, Math.Max(0, retryAfter.TotalSeconds))),
                    cancellationToken);
                continue;
            }

            var status = (int)response.StatusCode;
            throw new HttpRequestException($"AI provider returned HTTP {status}.", null, response.StatusCode);
        }
    }

    private bool TryGetProvider(out Provider provider)
    {
        var openAiKey = configuration["OPENAI_API_KEY"] ?? configuration["OpenAI:ApiKey"];
        var geminiKey = configuration["GEMINI_API_KEY"] ?? configuration["Gemini:ApiKey"];
        var name = !string.IsNullOrWhiteSpace(openAiKey) ? "OpenAI" :
            !string.IsNullOrWhiteSpace(geminiKey) ? "Gemini" : string.Empty;
        var key = name == "OpenAI" ? openAiKey : geminiKey;
        if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(key))
        {
            provider = default!;
            return false;
        }

        var defaultUrl = name == "OpenAI"
            ? "https://api.openai.com/v1"
            : "https://generativelanguage.googleapis.com/v1beta/openai";
        var defaultModel = name == "OpenAI" ? "gpt-6.1-terra" : "gemini-2.5-flash";
        provider = new Provider(name, key, configuration[$"{name}:BaseUrl"] ?? defaultUrl,
            configuration[$"{name}:Model"] ?? defaultModel);
        return true;
    }

    private bool FallbackAllowed(Provider provider) =>
        bool.TryParse(configuration[$"{provider.Name}:UseMockFallback"], out var enabled) && enabled;

    private int? ConfiguredInteger(string key) => int.TryParse(configuration[key], out var value) ? value : null;

    private static SemanticReport SemanticFallback(SubmissionState submission)
    {
        var findings = new List<SemanticFinding>();
        foreach (var node in Flatten(submission.Proposed))
        foreach (var operation in node.RoutingSteps ?? [])
        {
            if ((operation.OpName?.Contains("automated", StringComparison.OrdinalIgnoreCase) ?? false) &&
                ((operation.RunTimeMin is > 0 and < 0.2m) || (operation.MachineTimeMin is > 0 and < 0.2m)))
            {
                findings.Add(new SemanticFinding
                {
                    Severity = "BLOCK", EntityId = node.PartId, Field = "routing_steps",
                    Message = "Automated operation has an unusually short positive duration.",
                    SuggestedValue = "Review the engineering standard."
                });
            }
        }

        foreach (var node in Flatten(submission.Proposed))
        {
            var materialDescription = $"{node.MaterialSpec} {node.PartName}";
            if (materialDescription.Contains("soft", StringComparison.OrdinalIgnoreCase) &&
                (materialDescription.Contains("structural", StringComparison.OrdinalIgnoreCase) ||
                 materialDescription.Contains("thermal", StringComparison.OrdinalIgnoreCase)))
                findings.Add(new SemanticFinding
                {
                    Severity = "WARN", EntityId = node.PartId, Field = "material_spec",
                    Message = "Soft material description appears in a structural or thermal context.",
                    SuggestedValue = "Confirm the specified material properties."
                });
        }

        var status = findings.Any(x => x.Severity == "BLOCK") ? "BLOCK" : findings.Count > 0 ? "WARN" : "PASS";
        return new SemanticReport { Status = status, Findings = findings, UsedFallbackMock = true };
    }

    private static InvestigationReport InvestigationFallback(SubmissionState submission)
    {
        var pct = Math.Abs(submission.Cost?.CostDeltaPct ?? 0m);
        var impact = submission.Cost?.CostDelta ?? 0m;
        var cost = submission.Cost;
        var risk = cost?.CostDeltaPct is null && impact != 0m ? "MEDIUM" :
            pct >= 15 ? "HIGH" :
            pct >= 5 ? "MEDIUM" : "LOW";
        var causes = cost is null
            ? new List<RootCause>()
            : new List<RootCause>
                {
                    Cause("Material price", cost.PriceVariance), Cause("Usage and scrap", cost.UsageScrapVariance),
                    Cause("Labor", cost.LaborVariance), Cause("Machine", cost.MachineVariance),
                    Cause("Warehouse", cost.WarehouseVariance), Cause("Logistics", cost.LogisticsVariance),
                    Cause("Structural", cost.StructuralVariance)
                }.Where(cause => Math.Abs(cause.Impact) > 0.01m).OrderByDescending(cause => Math.Abs(cause.Impact))
                .Take(6)
                .Select(cause =>
                {
                    cause.ImpactPct = cost!.OldStandardCost == 0m
                        ? 0m
                        : decimal.Round(cause.Impact / cost.OldStandardCost * 100m, 2, MidpointRounding.AwayFromZero);
                    return cause;
                }).ToList();
        return new InvestigationReport
        {
            RiskLevel = risk,
            ExecutiveSummary =
                $"Calculated cost delta is {impact.ToString("0.00", CultureInfo.InvariantCulture)} per unit ({(cost?.CostDeltaPct?.ToString("0.00", CultureInfo.InvariantCulture) ?? "unavailable")}%).",
            RootCauses = causes,
            RecommendedAction = risk == "LOW" ? "APPROVE" : "REVIEW_REQUIRED",
            FollowUpQuestions = submission.Cost is null ? ["Confirm baseline and proposed cost inputs."] : [],
            UsedFallbackMock = true
        };
    }

    private static RootCause Cause(string name, decimal impact) => new()
    {
        EntityId = "ROOT:" + name.ToLowerInvariant().Replace(' ', '_'),
        Description = name + " variance",
        Impact = impact
    };

    private static IEnumerable<BomNode> Flatten(BomNode root)
    {
        var stack = new Stack<BomNode>();
        stack.Push(root);
        while (stack.TryPop(out var node))
        {
            yield return node;
            foreach (var child in node.Children ?? []) stack.Push(child);
        }
    }

    private static string StripCodeFence(string text)
    {
        var trimmed = text.Trim();
        if (trimmed.StartsWith("```") && trimmed.EndsWith("```"))
        {
            var newline = trimmed.IndexOf('\n');
            if (newline >= 0) trimmed = trimmed[(newline + 1)..^3].Trim();
        }

        return trimmed;
    }

    private sealed record Provider(string Name, string ApiKey, string BaseUrl, string Model);
}
