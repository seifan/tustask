// Personal documents are merged by task ID; metadata is a single entry.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ViraPersonalSync = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(function(key) {
      return JSON.stringify(key) + ':' + stable(value[key]);
    }).join(',') + '}';
    return JSON.stringify(value);
  }
  function index(document) {
    if (!Array.isArray(document)) return null;
    var entries = new Map();
    for (var item of document) {
      if (!item || typeof item !== 'object') return null;
      var id = item._viratasksMeta === true ? 'meta' :
        (typeof item.id === 'string' || typeof item.id === 'number' ? 'task:' + String(item.id) : null);
      if (!id || entries.has(id)) return null;
      entries.set(id, item);
    }
    return entries;
  }
  function merge(base, local, remote, preference) {
    var b = index(base), l = index(local), r = index(remote);
    if (!b || !l || !r) return {data: preference === 'remote' ? remote : local, conflicts: 1, whole: true,
      differences: [{local: local, remote: remote}]};
    var keys = new Set([...r.keys(), ...l.keys(), ...b.keys()]), data = [], differences = [];
    keys.forEach(function(id) {
      var before = b.get(id), mine = l.get(id), theirs = r.get(id), chosen;
      if (stable(mine) === stable(theirs) || stable(theirs) === stable(before)) chosen = mine;
      else if (stable(mine) === stable(before)) chosen = theirs;
      else { differences.push({local: mine, remote: theirs}); chosen = preference === 'remote' ? theirs : mine; }
      if (chosen !== undefined) data.push(chosen);
    });
    return {data: data, conflicts: differences.length, differences: differences};
  }
  return {merge: merge, equal: function(a, b) { return stable(a) === stable(b); }};
});
