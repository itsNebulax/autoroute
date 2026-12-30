export function parse(argv) {
  const [name = 'list', ...rest] = argv;
  const args = [];
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith('--')) flags[rest[i].slice(2)] = rest[i + 1]?.startsWith('--') === false ? rest[++i] : true;
    else args.push(rest[i]);
  }
  return { name, args, flags };
}
