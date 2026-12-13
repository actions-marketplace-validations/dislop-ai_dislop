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

const EMOJI_RE = /\p{Extended_Pictographic}/gu;

function maskInlineAndQuotes(text) {
  return maskInlineCode(text).replace(/“[^”\n]{1,40}”/g, (m) => " ".repeat(m.length));
}

export default definePackScripts({
  check(doc, ctx) {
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

      const emojis = masked.match(EMOJI_RE) || [];
      if (emojis.length > 0) {
        totalEmojis += emojis.length;
        allEmojis.push(...emojis);
        if (!firstEmojiSeg) firstEmojiSeg = seg;
      }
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
