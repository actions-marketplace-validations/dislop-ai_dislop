import { definePackScripts, maskInlineCode } from "dislop/sdk";

const ZH_IM_WRAPPER_PATTERNS = [
  {
    re: /(?:我这边|这边)?已完成初步(?:实测|调研|梳理|排查)[，,]?\s*(?:核心结论|具体情况|结果)如下[：:]|核心结论如下[：:]/,
    reason: "微信短消息中套用公文式“核心结论如下：”封装壳，改为直接说出结果更自然。",
  },
  {
    re: /烦请您那边/,
    reason: "“烦请您那边”属于过分客套的 AI 商务消息腔，直接说明需要对方配合的具体动作即可。",
  },
  {
    re: /有任何问题随时(?:发我|联系(?:小店|我们|客服))(?:[，,]?\s*(?:多谢|感谢|谢谢))?[。！!]?/,
    reason: "“有任何问题随时发我 / 联系小店”是典型客服与模型收尾套话，短消息可直接省去。",
  },
  {
    re: /亲[，,]\s*您好[！!]?/,
    reason: "“亲，您好”属于机械电商客服模板开场，建议改为直接回应买家的具体问题。",
  },
  {
    re: /非常感谢您对本店的关注与支持[！!。]?/,
    reason: "套用电商机器人寒暄句，未提供商品或发货信息，建议直接删去。",
  },
  {
    re: /(?:祝您(?:使用|把玩|购物)愉快[，,]?\s*)?期待您的宝贵好评(?:哦|喔)?[！!。]?/,
    reason: "“期待您的宝贵好评”属于机械电商求评套话，易引发反感，建议直接删去。",
  },
];

const CIRCLED_NUMERAL_RE = /[\u2460-\u2469]/g;
const CORNER_QUOTE_RE = /「[^」\n]{1,32}」/g;
const EM_DASH_ZH_RE = /——/;
const TRAILING_TILDE_RE = /～(?=\s|$|[！!。，,？?])|[\u4e00-\u9fff]～/;
const RANGE_TILDE_RE =
  /(?:(?:星期|周|礼拜)[一二三四五六日天末](?:上午|下午|晚上|早|晚)?\s*～\s*(?:星期|周|礼拜)?[一二三四五六日天末](?:上午|下午|晚上|早|晚)?|[\d一二三四五六七八九十百千万两]+(?:[点时分月日号周年岁天次倍%元块万亿])?\s*～\s*[\d一二三四五六七八九十百千万两]+|[A-Za-z0-9]\s*～\s*[A-Za-z0-9])/g;
const EMOJI_RE = /\p{Extended_Pictographic}/gu;

function maskInlineAndQuotes(text) {
  return maskInlineCode(text)
    .replace(/“[^”\n]{1,40}”/g, (m) => " ".repeat(m.length))
    .replace(RANGE_TILDE_RE, (m) => " ".repeat(m.length));
}

export default definePackScripts({
  check(doc, ctx) {
    let totalCircled = 0;
    let firstCircledSeg = null;
    let totalEmojis = 0;
    let firstEmojiSeg = null;
    const allEmojis = [];

    for (const seg of doc.segments) {
      if (seg.blockKind === "heading" || seg.meta?.isCodeStyle) continue;
      const text = seg.text.trim();
      const masked = maskInlineAndQuotes(text);

      for (const { re, reason } of ZH_IM_WRAPPER_PATTERNS) {
        const m = masked.match(re);
        if (m) {
          const hitQuote = text.slice(m.index, m.index + m[0].length);
          ctx.reportSuggestion({
            ruleId: "im-service-wrapper",
            priority: "strong",
            fixSafety: "manual",
            actionType: "prompt",
            targetId: seg.id,
            line: seg.line,
            originalQuote: hitQuote,
            reason,
            rewritePrompt: "删去客套寒暄或客服封装句，像真实聊天一样直接说出事实与待确认事项。",
          });
        }
      }

      const circled = masked.match(CIRCLED_NUMERAL_RE) || [];
      if (circled.length > 0) {
        totalCircled += circled.length;
        if (!firstCircledSeg) firstCircledSeg = seg;
      }

      const cornerQuotes = masked.match(CORNER_QUOTE_RE) || [];
      const hasEmDash = EM_DASH_ZH_RE.test(masked);
      if (hasEmDash || cornerQuotes.length >= 2) {
        const quoteSample = hasEmDash ? "——" : cornerQuotes.slice(0, 2).join(" / ");
        ctx.reportSuggestion({
          ruleId: "im-decorative-punctuation",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: quoteSample,
          reason: "微信短消息中混入书面装饰标点（“——”破折号或密集“「」”引号），呈现明显 AI 代写痕迹。",
          rewritePrompt: "改为自然口语断句、普通空格或简洁列表，去掉不必要的破折号与装饰引号。",
        });
      }

      const tildeMatch = masked.match(TRAILING_TILDE_RE);
      if (tildeMatch) {
        ctx.reportSuggestion({
          ruleId: "im-decorative-punctuation",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: text.slice(tildeMatch.index, tildeMatch.index + tildeMatch[0].length),
          reason: "即时消息中出现营销客服腔波浪号“～”，削弱真实沟通质感。",
          rewritePrompt: "删去语气拖尾波浪号“～”，按正常口语直接收句。",
        });
      }

      const emojis = masked.match(EMOJI_RE) || [];
      if (emojis.length > 0) {
        totalEmojis += emojis.length;
        allEmojis.push(...emojis);
        if (!firstEmojiSeg) firstEmojiSeg = seg;
      }
    }

    if (totalCircled >= 2 && firstCircledSeg) {
      ctx.reportSuggestion({
        ruleId: "im-decorative-punctuation",
        priority: "moderate",
        fixSafety: "manual",
        actionType: "prompt",
        targetId: firstCircledSeg.id,
        line: firstCircledSeg.line,
        originalQuote: firstCircledSeg.text.slice(0, 80),
        reason: `短消息中连续使用 ${totalCircled} 个带圈序号（①②③）行内堆叠要点，可读性差且呈现明显助手腔。`,
        rewritePrompt: "改用自然换行分段或简洁短横线列表，避免行内带圈序号堆砌。",
      });
    }

    if (totalEmojis >= 3 && firstEmojiSeg) {
      ctx.reportSuggestion({
        ruleId: "im-emoji-cluster",
        priority: "moderate",
        fixSafety: "manual",
        actionType: "prompt",
        targetId: firstEmojiSeg.id,
        line: firstEmojiSeg.line,
        originalQuote: allEmojis.slice(0, 6).join(""),
        reason: `单条即时消息中堆砌了 ${totalEmojis} 个装饰性表情符号（${allEmojis.slice(0, 6).join("")}），呈现典型电商/客服机器人模板腔。`,
        rewritePrompt: "去掉装饰性表情符号，直接保留商品状况、时间节点或处理结论。",
      });
    }
  },
});
