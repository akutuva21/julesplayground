import type { CompactSimulationResult, SimulationResults } from '../types';

export type SimulationResultPayload = SimulationResults | CompactSimulationResult;

function packRowMatrix(rows: Record<string, number>[], headers: string[]): ArrayBuffer {
  const columnCount = headers.length;
  const values = new Float64Array(rows.length * columnCount);
  let offset = 0;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    for (let colIndex = 0; colIndex < columnCount; colIndex++) {
      const value = row[headers[colIndex]];
      values[offset++] = typeof value === 'number' ? value : Number(value ?? Number.NaN);
    }
  }
  return values.buffer;
}

function unpackRowMatrix(
  buffer: ArrayBuffer,
  headers: string[],
  rowCount: number,
  columnCount: number,
  label: string,
): Record<string, number>[] {
  if (buffer.byteLength !== rowCount * columnCount * Float64Array.BYTES_PER_ELEMENT) {
    throw new Error(`Compact simulation result has invalid ${label} matrix dimensions`);
  }
  const values = new Float64Array(buffer);
  const rows: Record<string, number>[] = new Array(rowCount);
  let offset = 0;
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
    const row: Record<string, number> = {};
    for (let colIndex = 0; colIndex < columnCount; colIndex++) {
      row[headers[colIndex]] = values[offset++];
    }
    rows[rowIndex] = row;
  }
  return rows;
}

function resolveCompactSpeciesColumns(
  speciesRows: Record<string, number>[],
  speciesHeaders: string[],
): string[] | null {
  const firstRow = speciesRows[0];
  if (!firstRow) return null;
  const rowKeys = Object.keys(firstRow);
  const hasExtraTimeKey = !speciesHeaders.includes('time') && Object.prototype.hasOwnProperty.call(firstRow, 'time');
  const candidateHeaders = hasExtraTimeKey ? ['time', ...speciesHeaders] : speciesHeaders;
  if (rowKeys.length !== candidateHeaders.length) return null;
  for (let i = 0; i < candidateHeaders.length; i++) {
    if (!Object.prototype.hasOwnProperty.call(firstRow, candidateHeaders[i])) {
      return null;
    }
  }
  return candidateHeaders;
}

export function getCompactTransferables(compact: CompactSimulationResult): Transferable[] {
  return compact.speciesValues ? [compact.values, compact.speciesValues] : [compact.values];
}

export function toCompactSimulationResult(results: SimulationResults): CompactSimulationResult | null {
  if (results.data.length === 0 || results.headers.length === 0) return null;
  let dataBySuffixKey: string | undefined;
  if (results.dataBySuffix) {
    const suffixes = Object.entries(results.dataBySuffix);
    if (suffixes.length !== 1 || suffixes[0][1] !== results.data) return null;
    dataBySuffixKey = suffixes[0][0];
  }

  const columnCount = results.headers.length;
  const values = packRowMatrix(results.data, results.headers);
  const { data: _data, dataBySuffix: _suffixData, ...restMetadata } = results;

  // Also pack speciesData into a zero-copy transferable Float64Array when single-suffix or unsuffixed.
  if (
    Array.isArray(results.speciesData) &&
    results.speciesData.length > 0 &&
    Array.isArray(results.speciesHeaders) &&
    results.speciesHeaders.length > 0
  ) {
    let speciesDataBySuffixKey: string | undefined;
    let canCompactSpecies = true;
    if (results.speciesDataBySuffix) {
      const spSuffixes = Object.entries(results.speciesDataBySuffix);
      if (spSuffixes.length === 1 && spSuffixes[0][1] === results.speciesData) {
        speciesDataBySuffixKey = spSuffixes[0][0];
      } else {
        canCompactSpecies = false;
      }
    }

    const speciesMatrixHeaders = canCompactSpecies
      ? resolveCompactSpeciesColumns(results.speciesData, results.speciesHeaders)
      : null;

    if (speciesMatrixHeaders) {
      const speciesValues = packRowMatrix(results.speciesData, speciesMatrixHeaders);
      const { speciesData: _spData, speciesDataBySuffix: _spSuffixData, ...slimMetadata } = restMetadata;
      return {
        transport: 'float64-matrix',
        headers: results.headers,
        rowCount: results.data.length,
        columnCount,
        values,
        dataBySuffixKey,
        speciesMatrixHeaders,
        speciesRowCount: results.speciesData.length,
        speciesColumnCount: speciesMatrixHeaders.length,
        speciesValues,
        speciesDataBySuffixKey,
        metadata: slimMetadata,
      };
    }
  }

  return {
    transport: 'float64-matrix',
    headers: results.headers,
    rowCount: results.data.length,
    columnCount,
    values,
    dataBySuffixKey,
    metadata: restMetadata,
  };
}

export function materializeSimulationResult(payload: SimulationResultPayload): SimulationResults {
  if (!('transport' in payload)) return payload;
  if (payload.transport !== 'float64-matrix') throw new Error('Unsupported simulation result transport');

  const data = unpackRowMatrix(
    payload.values,
    payload.headers,
    payload.rowCount,
    payload.columnCount,
    'observable',
  );

  let speciesData = payload.metadata.speciesData;
  let speciesDataBySuffix = payload.metadata.speciesDataBySuffix;
  if (
    payload.speciesValues &&
    payload.speciesMatrixHeaders &&
    typeof payload.speciesRowCount === 'number' &&
    typeof payload.speciesColumnCount === 'number'
  ) {
    speciesData = unpackRowMatrix(
      payload.speciesValues,
      payload.speciesMatrixHeaders,
      payload.speciesRowCount,
      payload.speciesColumnCount,
      'species',
    );
    if (payload.speciesDataBySuffixKey) {
      speciesDataBySuffix = { [payload.speciesDataBySuffixKey]: speciesData };
    }
  }

  return {
    ...payload.metadata,
    headers: payload.headers,
    data,
    ...(payload.dataBySuffixKey ? { dataBySuffix: { [payload.dataBySuffixKey]: data } } : {}),
    ...(speciesData !== undefined ? { speciesData } : {}),
    ...(speciesDataBySuffix !== undefined ? { speciesDataBySuffix } : {}),
  };
}
