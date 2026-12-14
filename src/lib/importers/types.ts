export interface TabularData {
  headers: string[];
  rows: string[][];
  totalRows: number;
}

export interface ColumnMapping {
  dateCol?: number;
  timeCol?: number;
  spotNameCol?: number;
  categoryCol?: number;
  countryCol?: number;
  cityCol?: number;
  notesCol?: number;
  mapUrlCol?: number;
  latCol?: number;
  lngCol?: number;
  ticketStatusCol?: number;
  costEstimateCol?: number;
}

export interface TabularInspectResult {
  headers: string[];
  previewRows: string[][];
  totalRows: number;
  suggestedMapping: ColumnMapping;
}

/**
 * 預留給未來 Choice 3（檔案上傳 CSV / Excel）的標準擴充介面
 */
export interface FileDataSourceHandler {
  accepts(mimeType: string, filename: string): boolean;
  parse(file: Blob | Buffer): Promise<TabularData>;
}
