/**
 * Custom Sorting Algorithms implemented from scratch (zero usage of Array.prototype.sort).
 *
 * Includes:
 *  - Bubble Sort
 *  - Selection Sort
 *  - Insertion Sort
 *  - Merge Sort
 *  - Quick Sort
 *
 * Used in AlgoChat to sort live conversation lists by last message timestamp,
 * sort users by username, and power the interactive DSA Lab Sorting Visualizer
 * and side-by-side benchmark table.
 */
import type { SortingAlgorithmKey } from '../types/index.ts';

export type Comparator<T> = (a: T, b: T) => number;

export interface SortMetrics<T> {
  algorithm: SortingAlgorithmKey;
  sorted: T[];
  comparisons: number;
  swaps: number;
  durationMs: number;
}

export interface SortStep {
  array: number[];
  comparing: number[];
  swapping: number[];
  pivot: number | null;
  sortedIndices: number[];
  comparisons: number;
  swaps: number;
  description: string;
}

export interface SortingTraceResult {
  algorithm: SortingAlgorithmKey;
  steps: SortStep[];
  comparisons: number;
  swaps: number;
  durationMs: number;
}

export interface SortingAlgorithmInfo {
  key: SortingAlgorithmKey;
  name: string;
  best: string;
  average: string;
  worst: string;
  space: string;
  stable: boolean;
  summary: string;
}

export const SORTING_ALGORITHMS: SortingAlgorithmInfo[] = [
  {
    key: 'bubble',
    name: 'Bubble Sort',
    best: 'O(n)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    stable: true,
    summary:
      'Repeatedly compares adjacent elements and swaps them if out of order. Stops early when a full pass makes zero swaps.',
  },
  {
    key: 'selection',
    name: 'Selection Sort',
    best: 'O(n²)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    stable: false,
    summary:
      'Scans the unsorted suffix to find the minimum element and performs at most one swap per pass to place it at the boundary.',
  },
  {
    key: 'insertion',
    name: 'Insertion Sort',
    best: 'O(n)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    stable: true,
    summary:
      'Builds a sorted prefix one item at a time by shifting larger elements right. Very fast on nearly sorted chat lists.',
  },
  {
    key: 'merge',
    name: 'Merge Sort',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n log n)',
    space: 'O(n)',
    stable: true,
    summary:
      'Divide-and-conquer algorithm that splits the list into halves, sorts recursively, and merges the sorted halves cleanly.',
  },
  {
    key: 'quick',
    name: 'Quick Sort',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n²)',
    space: 'O(log n)',
    stable: false,
    summary:
      'Partitions elements around a pivot so smaller values sit left and larger values sit right, then recurses in place.',
  },
];

export function bubbleSort<T>(items: readonly T[], compare: Comparator<T>): SortMetrics<T> {
  const arr = [...items];
  const n = arr.length;
  let comparisons = 0;
  let swaps = 0;
  const start = performance.now();

  for (let i = 0; i < n - 1; i += 1) {
    let swapped = false;
    for (let j = 0; j < n - 1 - i; j += 1) {
      comparisons += 1;
      if (compare(arr[j], arr[j + 1]) > 0) {
        const temp = arr[j];
        arr[j] = arr[j + 1];
        arr[j + 1] = temp;
        swaps += 1;
        swapped = true;
      }
    }
    if (!swapped) break;
  }

  return {
    algorithm: 'bubble',
    sorted: arr,
    comparisons,
    swaps,
    durationMs: performance.now() - start,
  };
}

export function selectionSort<T>(items: readonly T[], compare: Comparator<T>): SortMetrics<T> {
  const arr = [...items];
  const n = arr.length;
  let comparisons = 0;
  let swaps = 0;
  const start = performance.now();

  for (let i = 0; i < n - 1; i += 1) {
    let minIdx = i;
    for (let j = i + 1; j < n; j += 1) {
      comparisons += 1;
      if (compare(arr[j], arr[minIdx]) < 0) {
        minIdx = j;
      }
    }
    if (minIdx !== i) {
      const temp = arr[i];
      arr[i] = arr[minIdx];
      arr[minIdx] = temp;
      swaps += 1;
    }
  }

  return {
    algorithm: 'selection',
    sorted: arr,
    comparisons,
    swaps,
    durationMs: performance.now() - start,
  };
}

export function insertionSort<T>(items: readonly T[], compare: Comparator<T>): SortMetrics<T> {
  const arr = [...items];
  const n = arr.length;
  let comparisons = 0;
  let swaps = 0;
  const start = performance.now();

  for (let i = 1; i < n; i += 1) {
    const key = arr[i];
    let j = i - 1;
    while (j >= 0) {
      comparisons += 1;
      if (compare(arr[j], key) > 0) {
        arr[j + 1] = arr[j];
        swaps += 1;
        j -= 1;
      } else {
        break;
      }
    }
    arr[j + 1] = key;
  }

  return {
    algorithm: 'insertion',
    sorted: arr,
    comparisons,
    swaps,
    durationMs: performance.now() - start,
  };
}

export function mergeSort<T>(items: readonly T[], compare: Comparator<T>): SortMetrics<T> {
  let comparisons = 0;
  let writes = 0;
  const start = performance.now();

  const merge = (left: T[], right: T[]): T[] => {
    const merged: T[] = [];
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) {
      comparisons += 1;
      if (compare(left[i], right[j]) <= 0) {
        merged.push(left[i]);
        i += 1;
      } else {
        merged.push(right[j]);
        j += 1;
      }
      writes += 1;
    }
    while (i < left.length) {
      merged.push(left[i]);
      i += 1;
      writes += 1;
    }
    while (j < right.length) {
      merged.push(right[j]);
      j += 1;
      writes += 1;
    }
    return merged;
  };

  const sort = (slice: readonly T[]): T[] => {
    if (slice.length <= 1) return [...slice];
    const mid = Math.floor(slice.length / 2);
    return merge(sort(slice.slice(0, mid)), sort(slice.slice(mid)));
  };

  const sorted = sort(items);
  return {
    algorithm: 'merge',
    sorted,
    comparisons,
    swaps: writes,
    durationMs: performance.now() - start,
  };
}

export function quickSort<T>(items: readonly T[], compare: Comparator<T>): SortMetrics<T> {
  const arr = [...items];
  let comparisons = 0;
  let swaps = 0;
  const start = performance.now();

  const swap = (i: number, j: number) => {
    if (i === j) return;
    const temp = arr[i];
    arr[i] = arr[j];
    arr[j] = temp;
    swaps += 1;
  };

  const partition = (low: number, high: number): number => {
    // Median-of-three pivot choice avoids O(n^2) on already-sorted chat lists.
    const mid = Math.floor((low + high) / 2);
    comparisons += 1;
    if (compare(arr[mid], arr[low]) < 0) swap(low, mid);
    comparisons += 1;
    if (compare(arr[high], arr[low]) < 0) swap(low, high);
    comparisons += 1;
    if (compare(arr[mid], arr[high]) < 0) swap(mid, high);

    const pivot = arr[high];
    let i = low - 1;
    for (let j = low; j < high; j += 1) {
      comparisons += 1;
      if (compare(arr[j], pivot) <= 0) {
        i += 1;
        swap(i, j);
      }
    }
    swap(i + 1, high);
    return i + 1;
  };

  const sort = (low: number, high: number) => {
    if (low >= high) return;
    const pivotIdx = partition(low, high);
    sort(low, pivotIdx - 1);
    sort(pivotIdx + 1, high);
  };

  sort(0, arr.length - 1);
  return {
    algorithm: 'quick',
    sorted: arr,
    comparisons,
    swaps,
    durationMs: performance.now() - start,
  };
}

export function sortByAlgorithm<T>(
  items: readonly T[],
  algorithm: SortingAlgorithmKey,
  compare: Comparator<T>,
): SortMetrics<T> {
  switch (algorithm) {
    case 'bubble':
      return bubbleSort(items, compare);
    case 'selection':
      return selectionSort(items, compare);
    case 'insertion':
      return insertionSort(items, compare);
    case 'merge':
      return mergeSort(items, compare);
    case 'quick':
      return quickSort(items, compare);
  }
}

export interface BenchmarkRow {
  algorithm: SortingAlgorithmKey;
  name: string;
  comparisons: number;
  swaps: number;
  durationMs: number;
  averageComplexity: string;
  spaceComplexity: string;
  stable: boolean;
}

/** Benchmarks all 5 sorting algorithms on identical copies of `input`. */
export function benchmarkAllSorts(input: readonly number[]): BenchmarkRow[] {
  const compare = (a: number, b: number) => a - b;
  const iterations = input.length <= 40 ? 250 : input.length <= 150 ? 40 : 10;

  return SORTING_ALGORITHMS.map((info) => {
    let last: SortMetrics<number> | null = null;
    const t0 = performance.now();
    for (let k = 0; k < iterations; k += 1) {
      last = sortByAlgorithm(input, info.key, compare);
    }
    const avgMs = (performance.now() - t0) / iterations;
    return {
      algorithm: info.key,
      name: info.name,
      comparisons: last?.comparisons ?? 0,
      swaps: last?.swaps ?? 0,
      durationMs: avgMs,
      averageComplexity: info.average,
      spaceComplexity: info.space,
      stable: info.stable,
    };
  });
}

/** Records frame-by-frame animation steps for the Sorting Visualizer. */
export function generateSortingTrace(
  algorithm: SortingAlgorithmKey,
  input: readonly number[],
): SortingTraceResult {
  const arr = [...input];
  const n = arr.length;
  const steps: SortStep[] = [];
  const sortedSet = new Set<number>();
  let comparisons = 0;
  let swaps = 0;
  const start = performance.now();

  const record = (
    comparing: number[],
    swapping: number[],
    pivot: number | null,
    description: string,
  ) => {
    if (steps.length > 900) return;
    steps.push({
      array: [...arr],
      comparing,
      swapping,
      pivot,
      sortedIndices: Array.from(sortedSet),
      comparisons,
      swaps,
      description,
    });
  };

  record([], [], null, `Initial array of ${n} elements ready for ${algorithm} sort.`);

  if (algorithm === 'bubble') {
    for (let i = 0; i < n - 1; i += 1) {
      let swapped = false;
      for (let j = 0; j < n - 1 - i; j += 1) {
        comparisons += 1;
        record([j, j + 1], [], null, `Comparing ${arr[j]} and ${arr[j + 1]}.`);
        if (arr[j] > arr[j + 1]) {
          [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
          swaps += 1;
          swapped = true;
          record([], [j, j + 1], null, `Swapped ${arr[j + 1]} and ${arr[j]}.`);
        }
      }
      sortedSet.add(n - 1 - i);
      if (!swapped) {
        for (let k = 0; k < n - 1 - i; k += 1) sortedSet.add(k);
        record([], [], null, 'No swaps in this pass — array is already sorted.');
        break;
      }
    }
  } else if (algorithm === 'selection') {
    for (let i = 0; i < n - 1; i += 1) {
      let minIdx = i;
      for (let j = i + 1; j < n; j += 1) {
        comparisons += 1;
        record(
          [minIdx, j],
          [],
          minIdx,
          `Checking if ${arr[j]} is smaller than current minimum ${arr[minIdx]}.`,
        );
        if (arr[j] < arr[minIdx]) {
          minIdx = j;
        }
      }
      if (minIdx !== i) {
        [arr[i], arr[minIdx]] = [arr[minIdx], arr[i]];
        swaps += 1;
        record([], [i, minIdx], null, `Placed minimum value ${arr[i]} at index ${i}.`);
      }
      sortedSet.add(i);
    }
  } else if (algorithm === 'insertion') {
    sortedSet.add(0);
    for (let i = 1; i < n; i += 1) {
      const key = arr[i];
      let j = i - 1;
      record([i], [], i, `Selected key ${key} at index ${i} to insert into sorted prefix.`);
      while (j >= 0) {
        comparisons += 1;
        record([j, j + 1], [], null, `Comparing key ${key} with ${arr[j]}.`);
        if (arr[j] > key) {
          arr[j + 1] = arr[j];
          swaps += 1;
          record([], [j, j + 1], null, `Shifted ${arr[j]} right to index ${j + 1}.`);
          j -= 1;
        } else {
          break;
        }
      }
      arr[j + 1] = key;
      sortedSet.add(i);
      record([], [j + 1], null, `Inserted key ${key} at index ${j + 1}.`);
    }
  } else if (algorithm === 'merge') {
    const mergeRange = (left: number, mid: number, right: number) => {
      const leftCopy = arr.slice(left, mid + 1);
      const rightCopy = arr.slice(mid + 1, right + 1);
      let i = 0;
      let j = 0;
      let k = left;

      while (i < leftCopy.length && j < rightCopy.length) {
        comparisons += 1;
        record(
          [left + i, mid + 1 + j],
          [],
          null,
          `Merging [${left}..${mid}] and [${mid + 1}..${right}]: comparing ${leftCopy[i]} vs ${rightCopy[j]}.`,
        );
        if (leftCopy[i] <= rightCopy[j]) {
          arr[k] = leftCopy[i];
          i += 1;
        } else {
          arr[k] = rightCopy[j];
          j += 1;
        }
        swaps += 1;
        if (left === 0 && right === n - 1) sortedSet.add(k);
        record([], [k], null, `Wrote ${arr[k]} into position ${k}.`);
        k += 1;
      }

      while (i < leftCopy.length) {
        arr[k] = leftCopy[i];
        i += 1;
        swaps += 1;
        if (left === 0 && right === n - 1) sortedSet.add(k);
        record([], [k], null, `Copied remaining left value ${arr[k]} into index ${k}.`);
        k += 1;
      }

      while (j < rightCopy.length) {
        arr[k] = rightCopy[j];
        j += 1;
        swaps += 1;
        if (left === 0 && right === n - 1) sortedSet.add(k);
        record([], [k], null, `Copied remaining right value ${arr[k]} into index ${k}.`);
        k += 1;
      }
    };

    const divide = (left: number, right: number) => {
      if (left >= right) return;
      const mid = Math.floor((left + right) / 2);
      divide(left, mid);
      divide(mid + 1, right);
      mergeRange(left, mid, right);
    };

    divide(0, n - 1);
  } else if (algorithm === 'quick') {
    const partition = (low: number, high: number): number => {
      const pivotVal = arr[high];
      let i = low - 1;
      record([], [], high, `Partitioning [${low}..${high}] around pivot ${pivotVal}.`);
      for (let j = low; j < high; j += 1) {
        comparisons += 1;
        record([j, high], [], high, `Comparing ${arr[j]} with pivot ${pivotVal}.`);
        if (arr[j] <= pivotVal) {
          i += 1;
          if (i !== j) {
            [arr[i], arr[j]] = [arr[j], arr[i]];
            swaps += 1;
            record([], [i, j], high, `Swapped ${arr[i]} into the ≤ pivot partition.`);
          }
        }
      }
      if (i + 1 !== high) {
        [arr[i + 1], arr[high]] = [arr[high], arr[i + 1]];
        swaps += 1;
      }
      sortedSet.add(i + 1);
      record([], [i + 1], i + 1, `Pivot ${pivotVal} locked into final index ${i + 1}.`);
      return i + 1;
    };

    const qs = (low: number, high: number) => {
      if (low > high) return;
      if (low === high) {
        sortedSet.add(low);
        return;
      }
      const p = partition(low, high);
      qs(low, p - 1);
      qs(p + 1, high);
    };

    qs(0, n - 1);
  }

  for (let i = 0; i < n; i += 1) sortedSet.add(i);
  steps.push({
    array: [...arr],
    comparing: [],
    swapping: [],
    pivot: null,
    sortedIndices: Array.from(sortedSet),
    comparisons,
    swaps,
    description: `Sorting complete (${comparisons} comparisons, ${swaps} ${algorithm === 'merge' ? 'writes' : 'swaps'}).`,
  });

  return {
    algorithm,
    steps,
    comparisons,
    swaps,
    durationMs: performance.now() - start,
  };
}
