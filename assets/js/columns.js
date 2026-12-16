// Which table columns hold answers, by header text (lower case). The self-test (study.js)
// blurs these columns; tap a cell to reveal it. New chapters work if their tables use these headers.
window.ANSWER_COLUMNS = {
  'what it means': 'q-hook', 'what it does': 'q-hook', 'answer': 'q-hook', 'why': 'q-hook',
  'tell them apart': 'q-hook', 'operational (oltp)': 'q-hook', 'analytical (olap)': 'q-hook',
  'what they do': 'q-hook', 'cloud wins when': 'q-hook', 'self-hosting wins when': 'q-hook',
  'example': 'q-hook', 'cost': 'q-hook', 'cloud computing': 'q-hook', 'supercomputing (hpc)': 'q-hook',
  'self-hosted': 'q-hook', 'cloud native': 'q-hook',
  'system of record': 'q-hook', 'derived data': 'q-hook', 'with cloud services': 'q-hook', 'chapter': 'q-hook',
  'value': 'q-hook', 'on each read': 'q-hook', 'on each post': 'q-hook', 'how often it fails': 'q-hook',
  'what happened': 'q-hook', 'claim': 'q-hook', 'how it works': 'q-hook', 'limits': 'q-hook',
  'natural fit': 'q-hook', 'normalised': 'q-hook', 'denormalised': 'q-hook', 'document model': 'q-hook',
  'relational model': 'q-hook', 'used by': 'q-hook', 'vertices': 'q-hook', 'edges': 'q-hook',
  'classic algorithm': 'q-hook', 'what it has': 'q-hook', 'detail': 'q-hook', 'mitigation': 'q-hook',
  'event sourcing log': 'q-hook', 'fact table': 'q-hook', 'best when': 'q-hook', 'weak at': 'q-hook',
  'lsm-tree': 'q-hook', 'b-tree': 'q-hook', 'row-oriented': 'q-hook', 'column-oriented': 'q-hook',
  'trade-off': 'q-hook', 'storage answer': 'q-hook', 'strength': 'q-hook', 'query compilation': 'q-hook',
  'vectorised processing': 'q-hook', 'data cube weakness': 'q-hook', 'new derived fact': 'q-hook',
  'request needs': 'q-hook', 'response needs': 'q-hook', 'safe?': 'q-hook', 'backward compatible?': 'q-hook',
  'forward compatible?': 'q-hook', "how the reader gets the writer's schema": 'q-hook', 'examples': 'q-hook',
  'network request': 'q-hook', 'who gets each message': 'q-hook', 'who encodes, who decodes': 'q-hook', 'weakness': 'q-hook',
  'what it buys': 'q-hook', 'who accepts writes': 'q-hook', 'what happens': 'q-hook', 'log record contains': 'q-hook',
  'how': 'q-hook', 'single-leader': 'q-hook', 'multi-leader': 'q-hook', 'how writes travel': 'q-hook', 'catch': 'q-hook',
  'how concurrent edits merge': 'q-hook', 'where used': 'q-hook', 'effect': 'q-hook', 'leaderless': 'q-hook',
  'single-leader (reading from the leader)': 'q-hook', 'siblings kept afterwards': 'q-hook', 'trade-offs': 'q-hook', 'verdict': 'q-hook', 'choose': 'q-hook',
  'where': 'q-hook', 'cons': 'q-hook', 'when a node is added': 'q-hook', 'upside': 'q-hook', 'downside': 'q-hook',
  "why it's hard": 'q-hook', 'write': 'q-hook', 'read': 'q-hook'
};
