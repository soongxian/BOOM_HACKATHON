# BOOM frontend

Run with Node.js 22.12 or newer. The interaction tests use Node's synchronous module hooks (22.15 or newer on the Node 22 line).

From the repository root:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
# Set VITE_API_TARGET in .env to your backend origin.
npm run dev
```

Open http://127.0.0.1:3000/. Vite proxies `/api`, `/Parts`, and `/ws` to `VITE_API_TARGET` from `.env`, defaulting to `https://outsell-fetch-snout.ngrok-free.dev`. Keep the backend running on port 5130 and start its tunnel with `ngrok http 5130`. HTTP proxy requests include `ngrok-skip-browser-warning` so API calls receive API responses instead of ngrok's browser warning page. To use the backend directly, set `VITE_API_TARGET=http://127.0.0.1:5130`. Restart Vite after changing the target. Keep `VITE_API_BASE_URL` unset when using the proxy; setting it makes browser requests go directly to the API and requires CORS. Offline demo records live in memory.

```powershell
npm run build
node --test tests/productInteraction.test.js
```

## ERP import

Under **Engineering editor & imports**, open **Import ERP BOMs**. Paste or choose both the approved and proposed files. Both must validate before the editor replaces its current BOMs. The dialog includes copyable JSON and CSV examples.

- **JSON** uses one root per file and recursive `children` arrays. Each node requires `part_id`, `part_name`, `type` (MAKE or BUY) and `qty_per`. BUY requires `unit_price`; MAKE requires `standard_lot_size`. Missing revision, unit of measure and scrap default to A, PCS and 0. Routing, storage and delivery can be omitted.
- **CSV** uses one row per part. Required columns are `parent_id,part_id,part_name,type,qty_per`. Leave `parent_id` blank on the single root. Row order does not matter. BUY requires `unit_price`; MAKE requires `standard_lot_size`. Optional columns include `revision,uom,scrap_rate,material_spec,routing_steps`.
- **Routing** uses a JSON array in `routing_steps`. Each step has `operation,description,setup_minutes,labour_minutes,machine_minutes,labour_rate,machine_rate,headcount,labour_overhead`. In CSV, enclose the array in a quoted cell and double embedded quotes.
- **Warehouse CSV fields** are `storage_type,storage_days,monthly_storage_per_unit,handling_per_unit,packaging_per_unit`. **Delivery CSV fields** are `freight_mode,supplier,freight_per_shipment,shipment_lot_size,duty_rate,insurance_per_unit`. Include all fields in a group or leave that group blank.
- Scrap, overhead and duty use fractions. Use unique part IDs within each BOM. If the same part appears in multiple branches, give each occurrence a distinct ID and use that ID for its descendants. Keep corresponding IDs consistent across the approved and proposed files so the review can match them.
