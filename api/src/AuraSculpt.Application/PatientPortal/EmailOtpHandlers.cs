using MediatR;

namespace AuraSculpt.Application.PatientPortal;

public sealed class RequestLoginOtpHandler(EmailOtpService service)
    : IRequestHandler<RequestLoginOtpCommand, OtpChallengeDto>
{
    public Task<OtpChallengeDto> Handle(RequestLoginOtpCommand request, CancellationToken ct)
        => service.StartLoginAsync(request.Phone, request.Email, ct);
}

public sealed class RequestRegistrationOtpHandler(EmailOtpService service)
    : IRequestHandler<RequestRegistrationOtpCommand, OtpChallengeDto>
{
    public Task<OtpChallengeDto> Handle(
        RequestRegistrationOtpCommand request,
        CancellationToken ct)
        => service.StartRegistrationAsync(request, ct);
}

public sealed class VerifyOtpHandler(EmailOtpService service)
    : IRequestHandler<VerifyOtpCommand, PatientSessionDto>
{
    public Task<PatientSessionDto> Handle(VerifyOtpCommand request, CancellationToken ct)
        => service.VerifyAsync(request.Phone, request.Email, request.Code, ct);
}

public sealed class VerifyRegistrationOtpHandler(EmailOtpService service)
    : IRequestHandler<VerifyRegistrationOtpCommand, RegisterAndBookResultDto>
{
    public Task<RegisterAndBookResultDto> Handle(
        VerifyRegistrationOtpCommand request,
        CancellationToken ct)
        => service.VerifyRegistrationAndBookAsync(request, ct);
}