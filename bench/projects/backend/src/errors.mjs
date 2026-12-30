export class NotFound extends Error {
  constructor(what) {
    super(what + ' not found');
    this.name = 'NotFound';
  }
}
