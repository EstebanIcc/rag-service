import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";

export async function ingestPlainText({
  moduleId,
  text,
  metadata = {},
  chunkSize = 1000,
  chunkOverlap = 150,
  vectorStore,
}) {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize,
    chunkOverlap,
  });
  const chunks = await splitter.splitText(text);
  const docs = chunks.map(
    (pageContent, i) =>
      new Document({
        pageContent,
        metadata: { ...metadata, module_id: moduleId, chunk_index: i },
      })
  );
  await vectorStore.addDocuments(docs);
  return docs.length;
}
