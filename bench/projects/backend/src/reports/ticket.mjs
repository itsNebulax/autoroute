import { describeTicket } from '../handlers/describe-ticket.mjs';
import { peekDevice } from '../handlers/peek-device.mjs';

export function ticketReport(ticketId, deviceId, cb) {
  describeTicket(ticketId, (err, text) => {
    if (err) return cb(err);
    peekDevice(deviceId, (_, label, active) => cb(null, text + ': ' + (label ?? 'no device') + (active ? '' : ' (off)')));
  });
}
