import { createRecordsGetHandler, createRecordsPostHandler } from '@/lib/recordsHandler';

export const POST = createRecordsPostHandler();
export const GET = createRecordsGetHandler();
