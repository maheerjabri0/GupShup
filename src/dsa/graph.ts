/**
 * Custom Undirected Adjacency List Graph modeling AlgoChat's user connection network.
 *
 * Vertices (V) represent users; edges (E) represent direct messaging connections.
 * Internally reuses our custom Queue (for BFS) and Stack (for DFS) so every
 * traversal avoids built-in Array.shift() overhead.
 *
 * Time Complexity:
 *  - addUser:               O(1)
 *  - addConnection:         O(1)
 *  - removeConnection:      O(1)
 *  - BFS:                   O(V + E)
 *  - DFS:                   O(V + E)
 *  - findMutualConnections: O(deg(u) + deg(v))
 *
 * Space Complexity: O(V + E)
 */
import { Queue } from './queue.ts';
import { Stack } from './stack.ts';

export interface GraphUserNode {
  id: string;
  label: string;
}

export interface GraphTraversalStep {
  algorithm: 'BFS' | 'DFS' | 'PATH';
  currentNode: string | null;
  frontier: string[];
  visited: string[];
  order: string[];
  activeEdge: [string, string] | null;
  path: string[];
  message: string;
}

export class UserGraph {
  private readonly adjacency = new Map<string, Set<string>>();
  private readonly labels = new Map<string, string>();

  /** Adds a user vertex to the graph. O(1). */
  public addUser(userId: string, label?: string): boolean {
    const key = userId.trim().toLowerCase();
    if (!key) return false;
    if (!this.adjacency.has(key)) {
      this.adjacency.set(key, new Set<string>());
    }
    this.labels.set(key, label?.trim() || key);
    return true;
  }

  /** Removes a user vertex and all incident edges. O(deg(v)). */
  public removeUser(userId: string): boolean {
    const key = userId.trim().toLowerCase();
    const neighbors = this.adjacency.get(key);
    if (!neighbors) return false;

    for (const neighbor of neighbors) {
      this.adjacency.get(neighbor)?.delete(key);
    }
    this.adjacency.delete(key);
    this.labels.delete(key);
    return true;
  }

  /** Adds an undirected connection edge between two users. O(1). */
  public addConnection(userA: string, userB: string): boolean {
    const a = userA.trim().toLowerCase();
    const b = userB.trim().toLowerCase();
    if (!a || !b || a === b) return false;

    if (!this.adjacency.has(a)) this.addUser(a);
    if (!this.adjacency.has(b)) this.addUser(b);

    const neighborsA = this.adjacency.get(a)!;
    const neighborsB = this.adjacency.get(b)!;
    if (neighborsA.has(b)) return false;

    neighborsA.add(b);
    neighborsB.add(a);
    return true;
  }

  /** Removes an undirected edge between two users. O(1). */
  public removeConnection(userA: string, userB: string): boolean {
    const a = userA.trim().toLowerCase();
    const b = userB.trim().toLowerCase();
    const removedA = this.adjacency.get(a)?.delete(b) ?? false;
    const removedB = this.adjacency.get(b)?.delete(a) ?? false;
    return removedA || removedB;
  }

  public hasConnection(userA: string, userB: string): boolean {
    return this.adjacency.get(userA.trim().toLowerCase())?.has(userB.trim().toLowerCase()) ?? false;
  }

  public getNeighbors(userId: string): string[] {
    const set = this.adjacency.get(userId.trim().toLowerCase());
    return set ? Array.from(set) : [];
  }

  public getUsers(): GraphUserNode[] {
    return Array.from(this.adjacency.keys()).map((id) => ({
      id,
      label: this.labels.get(id) ?? id,
    }));
  }

  public getEdges(): Array<[string, string]> {
    const edges: Array<[string, string]> = [];
    const seen = new Set<string>();

    for (const [u, neighbors] of this.adjacency.entries()) {
      for (const v of neighbors) {
        const edgeKey = u < v ? `${u}::${v}` : `${v}::${u}`;
        if (!seen.has(edgeKey)) {
          seen.add(edgeKey);
          edges.push(u < v ? [u, v] : [v, u]);
        }
      }
    }
    return edges;
  }

  /** Breadth-First Search returning vertices in level-order. O(V + E). */
  public BFS(startId: string): string[] {
    return this.bfsWithTrace(startId).order;
  }

  public bfsWithTrace(startId: string): { order: string[]; steps: GraphTraversalStep[] } {
    const start = startId.trim().toLowerCase();
    const steps: GraphTraversalStep[] = [];
    const order: string[] = [];

    if (!this.adjacency.has(start)) return { order, steps };

    const visited = new Set<string>([start]);
    const queue = new Queue<string>();
    queue.enqueue(start);

    steps.push({
      algorithm: 'BFS',
      currentNode: start,
      frontier: queue.toArray(),
      visited: Array.from(visited),
      order: [],
      activeEdge: null,
      path: [],
      message: `Enqueued starting user @${start} into the BFS Queue.`,
    });

    while (!queue.isEmpty()) {
      const current = queue.dequeue()!;
      order.push(current);

      steps.push({
        algorithm: 'BFS',
        currentNode: current,
        frontier: queue.toArray(),
        visited: Array.from(visited),
        order: [...order],
        activeEdge: null,
        path: [],
        message: `Dequeued @${current} and recorded it as visited #${order.length}.`,
      });

      const neighbors = this.getNeighbors(current);
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.enqueue(neighbor);
          steps.push({
            algorithm: 'BFS',
            currentNode: current,
            frontier: queue.toArray(),
            visited: Array.from(visited),
            order: [...order],
            activeEdge: [current, neighbor],
            path: [],
            message: `Discovered unvisited neighbor @${neighbor} via @${current}. Enqueued.`,
          });
        }
      }
    }

    return { order, steps };
  }

  /** Depth-First Search (iterative with custom Stack). O(V + E). */
  public DFS(startId: string): string[] {
    return this.dfsWithTrace(startId).order;
  }

  public dfsWithTrace(startId: string): { order: string[]; steps: GraphTraversalStep[] } {
    const start = startId.trim().toLowerCase();
    const steps: GraphTraversalStep[] = [];
    const order: string[] = [];

    if (!this.adjacency.has(start)) return { order, steps };

    const visited = new Set<string>();
    const stack = new Stack<string>();
    stack.push(start);

    steps.push({
      algorithm: 'DFS',
      currentNode: start,
      frontier: stack.toArray(),
      visited: [],
      order: [],
      activeEdge: null,
      path: [],
      message: `Pushed starting user @${start} onto the DFS Stack.`,
    });

    while (!stack.isEmpty()) {
      const current = stack.pop()!;
      if (visited.has(current)) continue;

      visited.add(current);
      order.push(current);

      steps.push({
        algorithm: 'DFS',
        currentNode: current,
        frontier: stack.toArray(),
        visited: Array.from(visited),
        order: [...order],
        activeEdge: null,
        path: [],
        message: `Popped and visited @${current} (order #${order.length}).`,
      });

      const neighbors = this.getNeighbors(current);
      for (let i = neighbors.length - 1; i >= 0; i -= 1) {
        const neighbor = neighbors[i];
        if (!visited.has(neighbor)) {
          stack.push(neighbor);
          steps.push({
            algorithm: 'DFS',
            currentNode: current,
            frontier: stack.toArray(),
            visited: Array.from(visited),
            order: [...order],
            activeEdge: [current, neighbor],
            path: [],
            message: `Pushed neighbor @${neighbor} onto the stack to explore deeper.`,
          });
        }
      }
    }

    return { order, steps };
  }

  /** Finds the shortest unweighted connection path between two users using BFS. O(V + E). */
  public findShortestPath(
    startId: string,
    targetId: string,
  ): { path: string[]; steps: GraphTraversalStep[] } {
    const start = startId.trim().toLowerCase();
    const target = targetId.trim().toLowerCase();
    const steps: GraphTraversalStep[] = [];

    if (!this.adjacency.has(start) || !this.adjacency.has(target)) {
      return { path: [], steps };
    }
    if (start === target) {
      return {
        path: [start],
        steps: [
          {
            algorithm: 'PATH',
            currentNode: start,
            frontier: [],
            visited: [start],
            order: [start],
            activeEdge: null,
            path: [start],
            message: `Start and target are the same user (@${start}).`,
          },
        ],
      };
    }

    const visited = new Set<string>([start]);
    const parent = new Map<string, string | null>([[start, null]]);
    const queue = new Queue<string>();
    const order: string[] = [];
    queue.enqueue(start);

    while (!queue.isEmpty()) {
      const current = queue.dequeue()!;
      order.push(current);

      if (current === target) {
        const path: string[] = [];
        let cursor: string | null = target;
        while (cursor !== null) {
          path.push(cursor);
          cursor = parent.get(cursor) ?? null;
        }
        path.reverse();

        steps.push({
          algorithm: 'PATH',
          currentNode: target,
          frontier: queue.toArray(),
          visited: Array.from(visited),
          order: [...order],
          activeEdge: path.length >= 2 ? [path[path.length - 2], path[path.length - 1]] : null,
          path,
          message: `Shortest path found (${path.length - 1} hop${path.length - 1 === 1 ? '' : 's'}): ${path.map((u) => `@${u}`).join(' → ')}.`,
        });
        return { path, steps };
      }

      for (const neighbor of this.getNeighbors(current)) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          parent.set(neighbor, current);
          queue.enqueue(neighbor);
          steps.push({
            algorithm: 'PATH',
            currentNode: current,
            frontier: queue.toArray(),
            visited: Array.from(visited),
            order: [...order],
            activeEdge: [current, neighbor],
            path: [],
            message: `Explored edge @${current} — @${neighbor} searching for @${target}.`,
          });
        }
      }
    }

    steps.push({
      algorithm: 'PATH',
      currentNode: null,
      frontier: [],
      visited: Array.from(visited),
      order,
      activeEdge: null,
      path: [],
      message: `No connection path exists between @${start} and @${target}.`,
    });
    return { path: [], steps };
  }

  /**
   * Finds mutual connections (shared direct neighbors) between two users
   * using bounded BFS level-1 traversal.
   */
  public findMutualConnections(userA: string, userB: string): string[] {
    const a = userA.trim().toLowerCase();
    const b = userB.trim().toLowerCase();
    const neighborsA = this.adjacency.get(a);
    const neighborsB = this.adjacency.get(b);
    if (!neighborsA || !neighborsB || a === b) return [];

    const mutuals: string[] = [];
    for (const candidate of neighborsA) {
      if (neighborsB.has(candidate)) {
        mutuals.push(candidate);
      }
    }
    return mutuals;
  }

  public clear(): void {
    this.adjacency.clear();
    this.labels.clear();
  }
}
