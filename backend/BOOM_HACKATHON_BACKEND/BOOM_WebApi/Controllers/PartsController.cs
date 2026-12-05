using BOOM_HACKATHON_BACKEND.Application.Parts;
using MediatR;
using Microsoft.AspNetCore.Mvc;

namespace BOOM_WebApi.Controllers;

[ApiController]
[Route("Parts")]
public sealed class PartsController(IMediator mediator) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<PART_DTO>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PART_DTO>>> Get(
        [FromQuery] Guid? partId, [FromQuery] string? name, [FromQuery] string? partType, CancellationToken cancellationToken)
    {
        var parts = await mediator.Send(new GetPartsQuery(partId, name, partType), cancellationToken);
        return Ok(parts);
    }
}
