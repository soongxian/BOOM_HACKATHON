# TEAM BOOM HACKATHON 💥

A demo application using React and C# to review Bill of Materials (BOM) changes, calculate manufacturing cost variances, and support AI-assisted engineering and finance decisions, built for participation in the Sea x OpenAI Regional Codex Hackathon.

## Features 🛠️

1. Interactive BOM editor with approved and proposed revisions, product visualization, and JSON/CSV imports (✅)
2. Rule-based validation and OpenAI-assisted semantic review of engineering changes (✅)
3. Cost comparison covering materials, labor, machines, warehouse storage, and logistics (✅)
4. AI-assisted investigation of cost variances with suggested improvements (✅)
5. Live pipeline updates through WebSockets with polling fallback (✅)
6. Finance approval and rejection workflow, audit history, and PDF evidence reports (✅)
7. Built-in scenarios and an offline demo mode for exploring the workflow (✅)

## Tips and Guide: 😎

#### Run the React frontend

1. Install Node.js 22.15 or newer.
2. Open a PowerShell terminal in the repository root and run:

   ```powershell
   cd frontend
   npm install
   ```

3. Set `VITE_API_TARGET` in `frontend/.env` to the local backend:

   ```dotenv
   VITE_API_TARGET=http://127.0.0.1:5130
   ```

4. Start the frontend with `npm run dev` and open [http://127.0.0.1:3000](http://127.0.0.1:3000).

When the backend is unavailable, the frontend uses offline demo mode. Demo records are stored in memory. Restart the frontend after changing `.env`.

#### Run the C# backend

1. Install the .NET 10 SDK and PostgreSQL. Create a PostgreSQL database named `boom`.
2. From the repository root, copy `.env.example` to `.env` if it does not already exist:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Configure the database connection and optional OpenAI API key in the root `.env` file:

   ```dotenv
   ConnectionStrings__DbContext=Host=localhost;Database=boom;Username=postgres;Password=<your-password>
   OpenAI__API_KEY=<your-openai-api-key>
   ```

   Leave `OpenAI__API_KEY` empty to use deterministic AI fallbacks. Restart the backend after changing `.env`.

4. Open another PowerShell terminal in the repository root and restore the backend:

   ```powershell
   cd backend/BOOM_HACKATHON_BACKEND
   dotnet restore
   ```

5. Prepare the database schema. The repository currently has no checked-in migrations. For a fresh database, install the EF Core 10 CLI if needed, then create and apply the initial migration:

   ```powershell
   dotnet tool install --global dotnet-ef --version "10.*"
   dotnet ef migrations add InitialCreate --project Infrastructure/DatabaseContext --startup-project BOOM_WebApi
   dotnet ef database update --project Infrastructure/DatabaseContext --startup-project BOOM_WebApi
   ```

6. Start the API:

   ```powershell
   dotnet run --project BOOM_WebApi
   ```

7. Open [Swagger](http://localhost:5130/swagger/index.html) to explore the API, then use the frontend to submit and review BOM changes.
