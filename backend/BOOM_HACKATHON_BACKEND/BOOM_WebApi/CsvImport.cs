using System.Globalization;
using System.Text;
using BOOM_PIPELINE.UseCase;

namespace BOOM_WebApi;

public static class CsvImport
{
    private const int MaxRecords = 5000;
    private const int MaxDepth = 100;
    private const int MaxNodes = 5000;

    public static async Task<BomNode> ParseAsync(Stream stream, CancellationToken cancellationToken)
    {
        using var reader = new StreamReader(stream, leaveOpen: true);
        var headerLine = await reader.ReadLineAsync(cancellationToken) ??
                         throw new InvalidDataException("CSV file is empty.");
        var headers = Split(headerLine).Select(value => value.Trim().TrimStart('\uFEFF').ToLowerInvariant()).ToArray();
        if (headers.Distinct(StringComparer.Ordinal).Count() != headers.Length)
            throw new InvalidDataException("CSV column names must be unique.");
        var required = new[] { "node_id", "parent_node_id", "part_id", "revision", "type", "uom", "qty_per" };
        foreach (var field in required)
            if (!headers.Contains(field, StringComparer.Ordinal))
                throw new InvalidDataException($"CSV header '{field}' is required.");

        var nodes = new Dictionary<string, BomNode>(StringComparer.Ordinal);
        var parents = new Dictionary<string, string?>(StringComparer.Ordinal);
        var operations = new Dictionary<string, HashSet<int>>(StringComparer.Ordinal);
        var recordCount = 0;
        string? line;
        while ((line = await reader.ReadLineAsync(cancellationToken)) is not null)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            if (++recordCount > MaxRecords) throw new InvalidDataException($"CSV cannot exceed {MaxRecords} records.");
            var values = Split(line);
            if (values.Count != headers.Length)
                throw new InvalidDataException(
                    $"CSV record {recordCount + 1} has a different number of columns than the header.");
            var row = headers.Select((header, index) => (header, value: values[index].Trim()))
                .ToDictionary(item => item.header, item => item.value, StringComparer.Ordinal);
            var nodeId = Required(row, "node_id");
            var parentId = Optional(row, "parent_node_id");
            if (!nodes.TryGetValue(nodeId, out var node))
            {
                if (nodes.Count >= MaxNodes) throw new InvalidDataException($"BOM cannot exceed {MaxNodes} nodes.");
                node = new BomNode
                {
                    PartId = Required(row, "part_id"), PartName = Optional(row, "part_name"),
                    Revision = Required(row, "revision"),
                    Type = Required(row, "type"), Uom = Required(row, "uom"), QtyPer = Decimal(row, "qty_per"),
                    ScrapRate = Decimal(row, "scrap_rate"), UnitPrice = Decimal(row, "unit_price"),
                    StandardLotSize = Integer(row, "standard_lot_size"),
                    MaterialSpec = Optional(row, "material_spec"), Notes = Optional(row, "notes"), Children = [],
                    RoutingSteps = [],
                    Warehouse = HasAny(row, "warehouse_storage_type", "warehouse_storage_days",
                        "warehouse_storage_rate_per_unit_month", "warehouse_handling_cost_per_unit",
                        "warehouse_packaging_cost_per_unit")
                        ? new WarehouseProfile
                        {
                            StorageType = Optional(row, "warehouse_storage_type"),
                            StorageDays = Decimal(row, "warehouse_storage_days"),
                            StorageRatePerUnitMonth = Decimal(row, "warehouse_storage_rate_per_unit_month"),
                            HandlingCostPerUnit = Decimal(row, "warehouse_handling_cost_per_unit"),
                            PackagingCostPerUnit = Decimal(row, "warehouse_packaging_cost_per_unit")
                        }
                        : null,
                    Logistics = HasAny(row, "freight_mode", "freight_cost_per_shipment", "shipment_lot_size",
                        "customs_duty_pct", "insurance_cost_per_unit")
                        ? new LogisticsProfile
                        {
                            FreightMode = Optional(row, "freight_mode"),
                            FreightCostPerShipment = Decimal(row, "freight_cost_per_shipment"),
                            ShipmentLotSize = Decimal(row, "shipment_lot_size"),
                            CustomsDutyPct = Decimal(row, "customs_duty_pct"),
                            InsuranceCostPerUnit = Decimal(row, "insurance_cost_per_unit"),
                            OriginRegion = Optional(row, "origin_region")
                        }
                        : null
                };
                nodes.Add(nodeId, node);
                parents.Add(nodeId, parentId);
                operations[nodeId] = [];
            }
            else if (!string.Equals(parents[nodeId], parentId, StringComparison.Ordinal))
                throw new InvalidDataException($"CSV node '{nodeId}' has conflicting parents.");

            var opSeq = Integer(row, "op_seq");
            if (opSeq.HasValue || !string.IsNullOrWhiteSpace(Optional(row, "op_name")))
            {
                if (!opSeq.HasValue || opSeq <= 0)
                    throw new InvalidDataException($"CSV node '{nodeId}' has an invalid op_seq.");
                if (!operations[nodeId].Add(opSeq.Value))
                    throw new InvalidDataException($"CSV node '{nodeId}' repeats op_seq {opSeq}.");
                node.RoutingSteps!.Add(new RoutingStep
                {
                    OpSeq = opSeq, OpName = Optional(row, "op_name"), WorkCenter = Optional(row, "work_center"),
                    SetupTimeMin = Decimal(row, "setup_time_min"), RunTimeMin = Decimal(row, "run_time_min"),
                    MachineTimeMin = Decimal(row, "machine_time_min"),
                    LaborRatePerHr = Decimal(row, "labor_rate_per_hr"),
                    MachineRatePerHr = Decimal(row, "machine_rate_per_hr"),
                    LaborHeadcount = Decimal(row, "labor_headcount"),
                    LaborOverheadPct = Decimal(row, "labor_overhead_pct"), Notes = Optional(row, "routing_notes")
                });
            }
        }

        if (nodes.Count == 0) throw new InvalidDataException("CSV must contain at least one BOM node.");
        var roots = nodes.Keys.Where(key => string.IsNullOrWhiteSpace(parents[key])).ToArray();
        if (roots.Length != 1)
            throw new InvalidDataException("CSV must contain exactly one root node with an empty parent_node_id.");
        foreach (var (nodeId, parentId) in parents)
        {
            if (string.IsNullOrWhiteSpace(parentId)) continue;
            if (!nodes.TryGetValue(parentId, out var parent))
                throw new InvalidDataException($"CSV node '{nodeId}' references missing parent '{parentId}'.");
            parent.Children!.Add(nodes[nodeId]);
        }

        var depthStack = new Stack<(BomNode Node, int Depth)>();
        depthStack.Push((nodes[roots[0]], 0));
        var visited = new HashSet<BomNode>();
        while (depthStack.TryPop(out var item))
        {
            if (item.Depth > MaxDepth) throw new InvalidDataException($"BOM nesting cannot exceed {MaxDepth} levels.");
            if (!visited.Add(item.Node)) continue;
            foreach (var child in item.Node.Children ?? []) depthStack.Push((child, item.Depth + 1));
        }

        if (visited.Count != nodes.Count)
            throw new InvalidDataException("CSV contains a disconnected or cyclic node tree.");
        return nodes[roots[0]];
    }

    private static List<string> Split(string line)
    {
        var result = new List<string>();
        var field = new StringBuilder();
        var quoted = false;
        for (var index = 0; index < line.Length; index++)
        {
            var current = line[index];
            if (current == '"')
            {
                if (quoted && index + 1 < line.Length && line[index + 1] == '"')
                {
                    field.Append('"');
                    index++;
                }
                else quoted = !quoted;
            }
            else if (current == ',' && !quoted)
            {
                result.Add(field.ToString());
                field.Clear();
            }
            else field.Append(current);
        }

        if (quoted) throw new InvalidDataException("CSV has an unterminated quoted field.");
        result.Add(field.ToString());
        return result;
    }

    private static bool HasAny(Dictionary<string, string> row, params string[] keys) =>
        keys.Any(key => !string.IsNullOrWhiteSpace(Optional(row, key)));

    private static string Required(Dictionary<string, string> row, string key) => !string.IsNullOrWhiteSpace(row[key])
        ? row[key]
        : throw new InvalidDataException($"CSV field '{key}' is required.");

    private static string? Optional(Dictionary<string, string> row, string key) =>
        row.TryGetValue(key, out var value) && !string.IsNullOrWhiteSpace(value) ? value : null;

    private static decimal? Decimal(Dictionary<string, string> row, string key) => Optional(row, key) is { } value
        ? decimal.Parse(value, NumberStyles.Number, CultureInfo.InvariantCulture)
        : null;

    private static int? Integer(Dictionary<string, string> row, string key) => Optional(row, key) is { } value
        ? int.Parse(value, NumberStyles.Integer, CultureInfo.InvariantCulture)
        : null;
}