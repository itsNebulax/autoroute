export function stats(service) {
  const { open, done } = service.stats();
  return 'open: ' + open + '\ndone: ' + done;
}
