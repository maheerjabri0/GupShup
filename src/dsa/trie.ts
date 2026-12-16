/**
 * Custom Trie (Prefix Tree) implementation for username search and autocomplete.
 *
 * Used in AlgoChat to provide instant prefix-based username suggestions
 * without scanning every user record on each keystroke.
 *
 * Time Complexity (L = length of username or prefix, K = characters in matching subtree):
 *  - insert(username):      O(L)
 *  - search(username):      O(L)
 *  - startsWith(prefix):    O(L)
 *  - autocomplete(prefix):  O(L + K)
 *  - delete(username):      O(L)
 *
 * Space Complexity: O(N * L) worst case when usernames share no prefixes.
 */

export class TrieNode {
  public readonly id: string;
  public readonly char: string;
  public readonly children: Record<string, TrieNode> = Object.create(null);
  public isEndOfWord = false;
  public word: string | null = null;

  constructor(id: string, char: string) {
    this.id = id;
    this.char = char;
  }
}

export interface TrieSnapshotNode {
  id: string;
  char: string;
  isEndOfWord: boolean;
  word: string | null;
  depth: number;
  children: TrieSnapshotNode[];
}

export type TrieTraceAction =
  | 'start'
  | 'traverse'
  | 'create'
  | 'mark-end'
  | 'found'
  | 'miss'
  | 'prefix-found'
  | 'collect'
  | 'delete';

export interface TrieTraceStep {
  action: TrieTraceAction;
  nodeId: string;
  visitedIds: string[];
  matchedIds: string[];
  message: string;
}

export class Trie {
  private root: TrieNode;
  private wordCount = 0;

  constructor() {
    this.root = new TrieNode('root', '∅');
  }

  private normalize(value: string): string {
    return value.trim().toLowerCase().replace(/^@+/, '');
  }

  /** Returns sorted child keys using a tiny insertion sort (avoiding built-in sort). */
  private getSortedChildKeys(node: TrieNode): string[] {
    const keys = Object.keys(node.children);
    for (let i = 1; i < keys.length; i += 1) {
      const current = keys[i];
      let j = i - 1;
      while (j >= 0 && keys[j] > current) {
        keys[j + 1] = keys[j];
        j -= 1;
      }
      keys[j + 1] = current;
    }
    return keys;
  }

  /** Inserts a username into the Trie character by character. O(L). */
  public insert(rawUsername: string): boolean {
    const username = this.normalize(rawUsername);
    if (!username) return false;

    let current = this.root;
    let path = 'root';

    for (let i = 0; i < username.length; i += 1) {
      const ch = username[i];
      path = `${path}/${ch}`;
      if (!current.children[ch]) {
        current.children[ch] = new TrieNode(path, ch);
      }
      current = current.children[ch];
    }

    if (current.isEndOfWord) return false;
    current.isEndOfWord = true;
    current.word = username;
    this.wordCount += 1;
    return true;
  }

  /** Checks for an exact username match. O(L). */
  public search(rawUsername: string): boolean {
    const username = this.normalize(rawUsername);
    if (!username) return false;
    const node = this.findNode(username);
    return node !== null && node.isEndOfWord;
  }

  /** Checks whether any inserted username begins with `rawPrefix`. O(L). */
  public startsWith(rawPrefix: string): boolean {
    const prefix = this.normalize(rawPrefix);
    if (!prefix) return true;
    return this.findNode(prefix) !== null;
  }

  /** Returns all usernames sharing `rawPrefix`, collected in lexicographical order. */
  public autocomplete(rawPrefix: string, limit = 12): string[] {
    const prefix = this.normalize(rawPrefix);
    const startNode = prefix ? this.findNode(prefix) : this.root;
    if (!startNode) return [];

    const results: string[] = [];
    const dfs = (node: TrieNode) => {
      if (results.length >= limit) return;
      if (node.isEndOfWord && node.word !== null) {
        results.push(node.word);
      }
      const keys = this.getSortedChildKeys(node);
      for (const ch of keys) {
        dfs(node.children[ch]);
      }
    };
    dfs(startNode);
    return results;
  }

  /** Deletes a username and prunes any orphaned branches on the way back up. O(L). */
  public delete(rawUsername: string): boolean {
    const username = this.normalize(rawUsername);
    if (!username) return false;

    let deleted = false;
    const remove = (node: TrieNode, index: number): boolean => {
      if (index === username.length) {
        if (!node.isEndOfWord) return false;
        node.isEndOfWord = false;
        node.word = null;
        deleted = true;
        this.wordCount -= 1;
        return Object.keys(node.children).length === 0;
      }
      const ch = username[index];
      const child = node.children[ch];
      if (!child) return false;

      const shouldPruneChild = remove(child, index + 1);
      if (shouldPruneChild) {
        delete node.children[ch];
        return !node.isEndOfWord && Object.keys(node.children).length === 0;
      }
      return false;
    };

    remove(this.root, 0);
    return deleted;
  }

  public insertWithTrace(rawUsername: string): { inserted: boolean; steps: TrieTraceStep[] } {
    const username = this.normalize(rawUsername);
    const steps: TrieTraceStep[] = [];
    if (!username) return { inserted: false, steps };

    const visited = ['root'];
    steps.push({
      action: 'start',
      nodeId: 'root',
      visitedIds: [...visited],
      matchedIds: [],
      message: `Starting insertion of "@${username}" at root node.`,
    });

    let current = this.root;
    let path = 'root';

    for (let i = 0; i < username.length; i += 1) {
      const ch = username[i];
      path = `${path}/${ch}`;
      if (!current.children[ch]) {
        current.children[ch] = new TrieNode(path, ch);
        visited.push(path);
        steps.push({
          action: 'create',
          nodeId: path,
          visitedIds: [...visited],
          matchedIds: [],
          message: `Edge '${ch}' did not exist. Created new node for character '${ch}'.`,
        });
      } else {
        visited.push(path);
        steps.push({
          action: 'traverse',
          nodeId: path,
          visitedIds: [...visited],
          matchedIds: [],
          message: `Reused existing prefix edge '${ch}'.`,
        });
      }
      current = current.children[ch];
    }

    const inserted = !current.isEndOfWord;
    current.isEndOfWord = true;
    current.word = username;
    if (inserted) this.wordCount += 1;

    steps.push({
      action: 'mark-end',
      nodeId: current.id,
      visitedIds: [...visited],
      matchedIds: [current.id],
      message: inserted
        ? `Marked node '${current.char}' as end-of-word for "@${username}".`
        : `"@${username}" already existed as a complete word in the Trie.`,
    });

    return { inserted, steps };
  }

  public searchWithTrace(rawUsername: string): { found: boolean; steps: TrieTraceStep[] } {
    const username = this.normalize(rawUsername);
    const steps: TrieTraceStep[] = [];
    if (!username) return { found: false, steps };

    const visited = ['root'];
    steps.push({
      action: 'start',
      nodeId: 'root',
      visitedIds: [...visited],
      matchedIds: [],
      message: `Searching exact username "@${username}" from root.`,
    });

    let current = this.root;
    for (let i = 0; i < username.length; i += 1) {
      const ch = username[i];
      const next = current.children[ch];
      if (!next) {
        steps.push({
          action: 'miss',
          nodeId: current.id,
          visitedIds: [...visited],
          matchedIds: [],
          message: `No child edge '${ch}' found. "@${username}" is absent.`,
        });
        return { found: false, steps };
      }
      current = next;
      visited.push(current.id);
      steps.push({
        action: 'traverse',
        nodeId: current.id,
        visitedIds: [...visited],
        matchedIds: [],
        message: `Followed edge '${ch}' (${i + 1}/${username.length}).`,
      });
    }

    if (current.isEndOfWord) {
      steps.push({
        action: 'found',
        nodeId: current.id,
        visitedIds: [...visited],
        matchedIds: [current.id],
        message: `Exact match found: "@${username}" (isEndOfWord = true).`,
      });
      return { found: true, steps };
    }

    steps.push({
      action: 'miss',
      nodeId: current.id,
      visitedIds: [...visited],
      matchedIds: [],
      message: `Prefix "@${username}" exists, but isEndOfWord is false (not a complete username).`,
    });
    return { found: false, steps };
  }

  public autocompleteWithTrace(rawPrefix: string): { matches: string[]; steps: TrieTraceStep[] } {
    const prefix = this.normalize(rawPrefix);
    const steps: TrieTraceStep[] = [];
    const visited = ['root'];

    steps.push({
      action: 'start',
      nodeId: 'root',
      visitedIds: [...visited],
      matchedIds: [],
      message: prefix
        ? `Traversing prefix "${prefix}" from root.`
        : 'Listing all usernames stored in the Trie.',
    });

    let current = this.root;
    for (let i = 0; i < prefix.length; i += 1) {
      const ch = prefix[i];
      const next = current.children[ch];
      if (!next) {
        steps.push({
          action: 'miss',
          nodeId: current.id,
          visitedIds: [...visited],
          matchedIds: [],
          message: `Prefix "${prefix}" stopped at missing character '${ch}'. 0 suggestions.`,
        });
        return { matches: [], steps };
      }
      current = next;
      visited.push(current.id);
      steps.push({
        action: 'traverse',
        nodeId: current.id,
        visitedIds: [...visited],
        matchedIds: [],
        message: `Matched prefix character '${ch}'.`,
      });
    }

    const prefixPath = [...visited];
    steps.push({
      action: 'prefix-found',
      nodeId: current.id,
      visitedIds: [...prefixPath],
      matchedIds: [],
      message: `Reached prefix subtree for "${prefix || '*'}". Collecting matching usernames.`,
    });

    const matches: string[] = [];
    const matchedIds: string[] = [];
    const collect = (node: TrieNode) => {
      if (matches.length >= 16) return;
      if (node.isEndOfWord && node.word !== null) {
        matches.push(node.word);
        matchedIds.push(node.id);
        steps.push({
          action: 'collect',
          nodeId: node.id,
          visitedIds: [...visited],
          matchedIds: [...matchedIds],
          message: `Collected autocomplete match "@${node.word}".`,
        });
      }
      for (const ch of this.getSortedChildKeys(node)) {
        const child = node.children[ch];
        visited.push(child.id);
        collect(child);
      }
    };
    collect(current);

    return { matches, steps };
  }

  private findNode(prefix: string): TrieNode | null {
    let current = this.root;
    for (let i = 0; i < prefix.length; i += 1) {
      const next = current.children[prefix[i]];
      if (!next) return null;
      current = next;
    }
    return current;
  }

  public getAllWords(): string[] {
    return this.autocomplete('', 500);
  }

  public get size(): number {
    return this.wordCount;
  }

  public clear(): void {
    this.root = new TrieNode('root', '∅');
    this.wordCount = 0;
  }

  /** Serializes the Trie into a plain tree structure for SVG rendering. */
  public toSnapshot(): TrieSnapshotNode {
    const build = (node: TrieNode, depth: number): TrieSnapshotNode => ({
      id: node.id,
      char: node.char,
      isEndOfWord: node.isEndOfWord,
      word: node.word,
      depth,
      children: this.getSortedChildKeys(node).map((ch) => build(node.children[ch], depth + 1)),
    });
    return build(this.root, 0);
  }
}
