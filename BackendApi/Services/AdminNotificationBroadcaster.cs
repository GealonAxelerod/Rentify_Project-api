using System.Collections.Concurrent;
using System.Threading.Channels;
using Rentify_Project_api.DTO.Outcoming;

namespace Rentify_Project_api.Services;

public interface IAdminNotificationBroadcaster
{
    ChannelReader<AdminNotificationDto> Subscribe(out Guid clientId);
    void Unsubscribe(Guid clientId);
    void Publish(AdminNotificationDto notification);
}

public class AdminNotificationBroadcaster : IAdminNotificationBroadcaster
{
    private readonly ConcurrentDictionary<Guid, Channel<AdminNotificationDto>> _subscribers = new();

    public ChannelReader<AdminNotificationDto> Subscribe(out Guid clientId)
    {
        clientId = Guid.NewGuid();
        var channel = Channel.CreateBounded<AdminNotificationDto>(new BoundedChannelOptions(100)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true,
            SingleWriter = false
        });
        _subscribers[clientId] = channel;
        return channel.Reader;
    }

    public void Unsubscribe(Guid clientId)
    {
        if (_subscribers.TryRemove(clientId, out var channel))
        {
            channel.Writer.TryComplete();
        }
    }

    public void Publish(AdminNotificationDto notification)
    {
        foreach (var subscriber in _subscribers.Values)
        {
            subscriber.Writer.TryWrite(notification);
        }
    }
}
