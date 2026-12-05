namespace BOOM_HACKATHON_BACKEND.Domain.Entities;

public sealed class PIPELINE_SUBMISSION
{
    public Guid ID { get; set; }
    public string STATUS { get; set; } = string.Empty;
    public string STATE_JSON { get; set; } = string.Empty;
    public DateTime CREATED_AT { get; set; }
    public uint VERSION { get; set; }
    public ICollection<PIPELINE_EVENT> EVENTS { get; set; } = new List<PIPELINE_EVENT>();
}

public sealed class PIPELINE_EVENT
{
    public long ID { get; set; }
    public Guid SUBMISSION_ID { get; set; }
    public string EVENT_JSON { get; set; } = string.Empty;
    public PIPELINE_SUBMISSION? SUBMISSION { get; set; }
}
