namespace BOOM_WebApi;

internal static class EnvironmentFile
{
    internal static void Load(string startDirectory)
    {
        for (DirectoryInfo? directory = new(startDirectory); directory is not null; directory = directory.Parent)
        {
            var path = Path.Combine(directory.FullName, ".env");
            if (!File.Exists(path)) continue;

            // The local file uses key=value entries and ASP.NET's double-underscore key names.
            using var stream = File.OpenRead(path);
            using var settings = new ConfigurationManager();
            settings.AddIniStream(stream);
            foreach (var setting in settings.AsEnumerable())
            {
                if (Environment.GetEnvironmentVariable(setting.Key) is null)
                    Environment.SetEnvironmentVariable(setting.Key, setting.Value);
            }
            return;
        }
    }
}
