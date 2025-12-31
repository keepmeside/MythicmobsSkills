/**
 * Embedding Service using Transformers.js
 * Uses all-MiniLM-L6-v2 model for 384-dimensional embeddings
 */

import { pipeline, Pipeline } from '@xenova/transformers';

let embeddingPipeline: Pipeline | null = null;

async function getEmbeddingPipeline(): Promise<Pipeline> {
    if (!embeddingPipeline) {
        console.error('[MCP Memory] Loading embedding model...');
        embeddingPipeline = await pipeline(
            'feature-extraction',
            'Xenova/all-MiniLM-L6-v2',
            { quantized: true }
        );
        console.error('[MCP Memory] Embedding model loaded');
    }
    return embeddingPipeline;
}

/**
 * Generate embedding for a text string
 * @param text Text to embed
 * @returns 384-dimensional embedding vector
 */
export async function generateEmbedding(text: string): Promise<number[]> {
    if (!text || text.trim().length === 0) {
        throw new Error('Text cannot be empty');
    }

    const pipe = await getEmbeddingPipeline();

    // Truncate very long texts (model has 512 token limit)
    const truncatedText = text.slice(0, 8000);

    const output = await pipe(truncatedText, {
        pooling: 'mean',
        normalize: true,
    });

    // Convert to regular array
    return Array.from(output.data as Float32Array);
}

/**
 * Generate embeddings for multiple texts (batch processing)
 * @param texts Array of texts to embed
 * @returns Array of 384-dimensional embedding vectors
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
    const embeddings: number[][] = [];

    for (const text of texts) {
        const embedding = await generateEmbedding(text);
        embeddings.push(embedding);
    }

    return embeddings;
}

/**
 * Calculate cosine similarity between two vectors
 */
export function cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
        throw new Error('Vectors must have the same length');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }

    if (normA === 0 || normB === 0) return 0;

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}
