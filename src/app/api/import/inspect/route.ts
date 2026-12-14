import { NextResponse } from 'next/server';
import { requireDbUser } from '@/lib/trips';
import { parseDelimitedText, inferColumnMapping } from '@/lib/importers/parser';
import { fetchPublicGoogleSheet } from '@/lib/importers/publicSheet';

export async function POST(req: Request) {
  try {
    await requireDbUser();

    const body = await req.json();
    const type = body.type as 'tsv' | 'public_sheet';

    let data;
    if (type === 'public_sheet') {
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url) {
        return NextResponse.json({ error: '請提供有效的 Google Sheet 網址' }, { status: 400 });
      }
      data = await fetchPublicGoogleSheet(url);
    } else {
      const text = typeof body.text === 'string' ? body.text : '';
      if (!text.trim()) {
        return NextResponse.json({ error: '請提供貼上的文字內容' }, { status: 400 });
      }
      data = parseDelimitedText(text);
    }

    if (data.headers.length === 0 && data.rows.length === 0) {
      return NextResponse.json({ error: '解析結果為空，請確認資料格式' }, { status: 400 });
    }

    const suggestedMapping = inferColumnMapping(data.headers);

    return NextResponse.json({
      headers: data.headers,
      previewRows: data.rows.slice(0, 5),
      rows: data.rows,
      totalRows: data.totalRows,
      suggestedMapping,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '解析表格失敗';
    const status = message.includes('Unauthorized') ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
