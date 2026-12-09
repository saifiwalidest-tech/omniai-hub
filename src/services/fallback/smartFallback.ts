import { AIModel, ChatAttachment, ChatMessage, FallbackCandidate, ModelCapability } from '../../types';

export function estimateMessageTokens(messages: ChatMessage[]): number {
  let chars = 0;
  for (const m of messages) {
    chars += (m.content || '').length;
    if (m.attachments) {
      for (const att of m.attachments) {
        if (att.textContent) chars += att.textContent.length;
        if (att.kind === 'image') chars += 1000;
      }
    }
  }
  return Math.ceil(chars / 3.5);
}

export function inferNeededCapabilities(messages: ChatMessage[]): ModelCapability[] {
  const needed = new Set<ModelCapability>(['chat']);
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const fullText = messages.map((m) => m.content).join('\n');

  if (messages.some((m) => m.attachments?.some((a) => a.kind === 'image'))) {
    needed.add('vision');
  }
  if (/[\u0600-\u06FF]/.test(fullText)) {
    needed.add('arabic');
  }
  if (
    lastUser &&
    /(```|function |const |import |def |class |SELECT |<div|برمجة|كود|خطأ برمجي)/i.test(lastUser.content)
  ) {
    needed.add('coding');
  }
  if (estimateMessageTokens(messages) > 24000) {
    needed.add('long_context');
  }
  return Array.from(needed);
}

export function rankFallbackModels(
  currentModelId: string,
  allModels: AIModel[],
  messages: ChatMessage[],
  rateLimitedModelIds: Set<string>,
  demoMode: boolean
): FallbackCandidate[] {
  const neededCaps = inferNeededCapabilities(messages);
  const estTokens = estimateMessageTokens(messages);

  const candidates: FallbackCandidate[] = [];

  for (const model of allModels) {
    if (model.id === currentModelId) continue;
    if (rateLimitedModelIds.has(model.id)) continue;
    if (model.availability === 'disabled') continue;

    // Only suggest real configured models unless demo mode is active or model is demo
    const isReady = model.availability === 'available' || (demoMode && model.availability === 'demo');
    if (!isReady && model.availability === 'needs_key') continue;

    let score = model.qualityRank * 0.5;
    const reasons: string[] = [];

    if (model.availability === 'available') {
      score += 100;
      reasons.push('جاهز ومفتاح API مهيأ');
    } else if (model.availability === 'demo') {
      score += 20;
      reasons.push('وضع تجريبي');
    }

    if (model.pricingTier === 'free' || model.pricingTier === 'free_limited' || model.pricingTier === 'open_weight_local') {
      score += 15;
    }

    let capMatches = 0;
    for (const cap of neededCaps) {
      if (model.capabilities.includes(cap)) {
        capMatches += 1;
      }
    }
    score += capMatches * 18;
    if (neededCaps.includes('vision') && model.supportsImages) {
      reasons.push('يدعم الصور');
    }
    if (neededCaps.includes('coding') && model.capabilities.includes('coding')) {
      reasons.push('قوي في البرمجة');
    }
    if (neededCaps.includes('arabic') && model.capabilities.includes('arabic')) {
      reasons.push('يدعم العربية');
    }

    if (model.contextLength && model.contextLength >= estTokens * 1.2) {
      score += 20;
      reasons.push('سياق كافٍ للمحادثة');
    } else if (model.contextLength && model.contextLength < estTokens) {
      score -= 25;
    }

    candidates.push({ model, score, reasons });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

/**
 * Adapts conversation history when switching to a target model:
 * - Preserves full context across provider switches
 * - Converts unsupported attachments (e.g. images sent to a text-only model) into descriptive text notes
 * - Trims oldest non-system turns if estimated tokens exceed target model contextLength
 */
export function adaptMessagesForModel(
  messages: ChatMessage[],
  targetModel: AIModel,
  systemPrompt?: string
): ChatMessage[] {
  const adapted: ChatMessage[] = [];

  if (systemPrompt && systemPrompt.trim()) {
    adapted.push({
      id: 'sys-prompt',
      role: 'system',
      content: systemPrompt.trim(),
      createdAt: 0,
    });
  }

  for (const msg of messages) {
    if (msg.error || msg.role === 'system') continue;

    let content = msg.content || '';
    const keptAttachments: ChatAttachment[] = [];

    if (msg.attachments && msg.attachments.length > 0) {
      for (const att of msg.attachments) {
        if (att.kind === 'image') {
          if (targetModel.supportsImages) {
            keptAttachments.push(att);
          } else {
            content += `\n\n[مرفق صورة: ${att.name} — تم تخطي البيانات المرئية لأن النموذج الجديد نصي فقط]`;
          }
        } else if (att.textContent) {
          content += `\n\n[ملف مرفق: ${att.name}]\n\`\`\`\n${att.textContent.slice(0, 12000)}\n\`\`\``;
        } else {
          content += `\n\n[ملف مرفق: ${att.name} (${att.mimeType})]`;
        }
      }
    }

    adapted.push({
      ...msg,
      content: content.trim(),
      attachments: keptAttachments.length > 0 ? keptAttachments : undefined,
    });
  }

  // Fit within target model context window (leave 25% headroom for output)
  const maxInputTokens = targetModel.contextLength ? Math.floor(targetModel.contextLength * 0.75) : 24000;
  while (adapted.length > 2 && estimateMessageTokens(adapted) > maxInputTokens) {
    // Remove oldest non-system message
    const removeIdx = adapted[0]?.role === 'system' ? 1 : 0;
    if (removeIdx < adapted.length - 1) {
      adapted.splice(removeIdx, 1);
    } else {
      break;
    }
  }

  return adapted;
}
