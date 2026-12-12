import { definePackScripts, maskInlineCode } from "dislop/sdk";

const ZH_PLACEHOLDER_UI_COPY =
  /^(?:卡片标题|功能(?:一|二|三|标题|名称)|此处输入(?:简短)?描述|请输入(?:您的)?(?:标题|标语|内容)|按钮文字|示例文本)$/;

const ZH_PROMPT_ECHO_HERO_RE =
  /(?:开启[^\s，。！？]{0,8}新纪元|一站式智能赋能平台|全方位重塑(?:您的)?(?:工作流|工作方式|业务体验)|重新定义[^\s，。！？]{2,8}新标准|智能驱动的新一代)/;

const ZH_LEADING_EMOJI_RE = /^[\u{1F300}-\u{1FAFF}\u2600-\u27BF]\uFE0F?\s*[\u4e00-\u9fff]/u;

const ZH_FAKE_TESTIMONIAL_RE =
  /彻底改变了我们团队的(?:工作|协作|交付)方式/;

const ZH_UI_SLOGAN_REGRESSION_RE =
  /(?:新纪元|全方位赋能|一站式闭环|颠覆性体验|丝滑体验|(?:不是|并非)[^，。]{1,16}[，,]\s*而是)/;

export default definePackScripts({
  check(doc, ctx) {
    const emojiPrefixedSegs = [];

    for (const seg of doc.segments) {
      const text = seg.text.trim();
      const masked = maskInlineCode(text);
      const isStatusGlyph = /^[\u2705\u2713-\u2718\u274C\u274E\u26A0\u2610-\u2612\u{1F7E0}-\u{1F7EB}\u{1F534}\u{1F535}]/u.test(text);

      if (ZH_PLACEHOLDER_UI_COPY.test(masked)) {
        ctx.reportDefect({
          ruleId: "placeholder-ui-copy",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          fixSafety: "manual",
          actionType: "prompt",
          reason: "前端界面节点中遗留了未替换的组件脚手架假文。",
          rewritePrompt: "按实际功能写出读者可以执行的操作。核实不了用途时，单列问题向产品负责人确认，保留原有控件。",
        });
        continue;
      }

      if (ZH_PROMPT_ECHO_HERO_RE.test(masked)) {
        ctx.reportSuggestion({
          ruleId: "prompt-echo-copy",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          reason: "“开启新纪元 / 全方位重塑 / 一站式赋能”属于典型的生成式落地页空洞口号，无法传达产品具体用途。",
          rewritePrompt: "按实际页面写清用户能做什么、操作后会看到什么。写明适用条件。没有实测依据就别承诺能节省多少时间。",
        });
      }

      if (ZH_FAKE_TESTIMONIAL_RE.test(masked)) {
        ctx.reportSuggestion({
          ruleId: "synthetic-testimonial-cliche",
          priority: "moderate",
          fixSafety: "manual",
          actionType: "prompt",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          reason: "“彻底改变了我们团队的协作方式”是高频 AI 编造的客户评价模板句。",
          rewritePrompt: "核对反馈原文和署名授权。缺少出处或授权时，单列待确认，暂不发布这条评价。",
        });
      }

      if (
        seg.blockKind !== "table-cell" &&
        !seg.inTableCell &&
        !isStatusGlyph &&
        ZH_LEADING_EMOJI_RE.test(text) &&
        text.length <= 36
      ) {
        emojiPrefixedSegs.push(seg);
      }
    }

    if (emojiPrefixedSegs.length >= 3) {
      const first = emojiPrefixedSegs[0];
      ctx.reportSuggestion({
        ruleId: "emoji-feature-grid",
        priority: "hint",
        fixSafety: "manual",
        actionType: "prompt",
        targetId: first.id,
        line: first.line,
        originalQuote: first.text,
        reason: `有 ${emojiPrefixedSegs.length} 处文字以表情符号开头，检查这些符号是否抢了标题的注意力。`,
        rewritePrompt: "先去掉一个装饰前缀对照阅读，保留帮助识别状态或快速定位的符号。",
      });
    }
  },

  verifyFix(_issue, candidateText) {
    if (candidateText && ZH_UI_SLOGAN_REGRESSION_RE.test(candidateText)) {
      return {
        ok: false,
        reason: "界面改写文案引入了“新纪元 / 全方位赋能 / 丝滑体验 / 不是…而是…”等二阶营销口号。",
      };
    }
    return { ok: true };
  },
});
