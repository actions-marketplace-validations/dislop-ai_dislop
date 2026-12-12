import { definePackScripts, maskInlineCode } from "dislop/sdk";

const ZH_PLACEHOLDER_PATTERNS = [
  /\[(?:待补充|待填写|此处插入|请填写|占位符|待确认|公司名称|项目名称|姓名|日期)(?:[：:\s][^\][\n]{0,40})?\](?!\s*\()/g,
  /【[^】\n]{0,20}(?:待补充|待填写|此处插入|请填写|请替换|占位符)[^】\n]{0,20}】/g,
  /(?:单击此处添加(?:标题|副标题|文本|备注)|点击此处输入(?:标题|正文|内容))/g,
];

// “以下是”也常用于介绍适用人群和条件。先确认有交稿语气，再决定能否整段去掉。
const ZH_DELIVERY_RE =
  /^(?:(?:好的|当然可以|当然|没问题)[，,！!]?\s*(?:以下是|下面是|这是为您|这里为您|我已经为您)|(?:以下是|下面是)(?:我?为[您你]|(?:整理|修改|润色|优化|重写|起草)后)|这是为您|这里为您|我已经为您)[^\n：:。！？]{0,48}(?:[：:]\s*|。?$)/;

const ZH_DELIVERY_TITLE_RE =
  /^(?:(?:好的|当然可以|当然|没问题)[，,！!]?\s*)?(?:以下是|下面是|这是|这里|我已经)(?:我?为[您你]|[您你]要的|我)?(?:(?:整理|修改|更新|润色|优化|撰写|重写|起草|生成)(?:好|后)?的)?([^：:。]+)[：:。]?$/;

const ZH_GENERIC_TITLE_RE =
  /^(?:发版说明|上线说明|发布说明|交付简报|简报|通知|公告|说明|草稿|文稿|邮件|发言稿|报告|回复|摘要|总结|文案|内容|版本|方案|清单|正文)$/;

const ZH_SIGNOFF_RE =
  /^(?:希望(?:以上|这份|这些|上述|这)(?:内容|方案|回答|总结|信息)?对(?:您|你)有(?:所)?帮助|如果(?:您|你)(?:还有其他问题|需要进一步(?:修改|调整|补充|展开))[，,]?(?:请)?(?:随时)?(?:告诉我|提问)|需要我为(?:您|你)进一步(?:展开|细化|调整)(?:吗|么)?)[。！!？?]?$/;

const ZH_CHATBOT_TEXT_RE =
  /^(?:作为一(?:名|个)(?:人工智能|大语言模型|语言模型)|希望(?:以上|这份|这些|上述|这)(?:内容|方案|回答|总结|信息)?对(?:您|你)有(?:所)?帮助|如果(?:您|你)(?:还有其他问题|需要进一步(?:修改|调整|补充|展开)).*(?:告诉我|提问)[。！!]?|需要我为(?:您|你)进一步(?:展开|细化|调整).*[？?]$)/;

const ZH_CUTOFF_OR_REFUSAL_RE =
  /(?:截至我的知识截止(?:日期|时间)|很抱歉[，,]作为一(?:名|个)人工智能|我无法满足该请求)/;

const ZH_DOCX_BROKEN_FIELD_REF_RE =
  /错误[！!]\s*(?:未找到引用源|未定义书签|书签自引用无效)[。.]?/;

const ZH_WRAPPER_REGRESSION_RE =
  /^(?:好的[，,！!]|以下是为您|希望以上内容对您)/;

export default definePackScripts({
  check(doc, ctx) {
    for (const [index, seg] of doc.segments.entries()) {
      const text = seg.text.trim();
      const proseOnly = maskInlineCode(text);

      for (const re of ZH_PLACEHOLDER_PATTERNS) {
        for (const m of proseOnly.matchAll(re)) {
          const hitQuote = text.slice(m.index, m.index + m[0].length);
          ctx.reportDefect({
            ruleId: "unfilled-placeholder",
            severity: "error",
            targetId: seg.id,
            line: seg.line,
            originalQuote: hitQuote,
            fixSafety: "manual",
            actionType: "prompt",
            reason: "正文中存在未替换的中文模板占位符或默认假文。",
            rewritePrompt: "只用有出处的信息补全。保留同句的期限、条件和例外。没有依据时，单列缺项，向作者确认后再发布。",
          });
        }
      }

      // 在原文上截取前缀，避免把冒号后的行内代码当成空白一起删除。
      const delivery = text.match(ZH_DELIVERY_RE)?.[0];
      const signoff = ZH_SIGNOFF_RE.test(text);
      if (delivery || signoff || ZH_CHATBOT_TEXT_RE.test(proseOnly)) {
        // 专有标题可能只出现在导语里。与上一行标题逐字相同才可以省略。
        const title = delivery?.trim().match(ZH_DELIVERY_TITLE_RE)?.[1];
        const previous = doc.segments[index - 1];
        const repeated = previous?.blockKind === "heading" && previous.text.trim() === title;
        const safe = signoff || repeated || ZH_GENERIC_TITLE_RE.test(title || "");
        ctx.reportDefect({
          ruleId: "chatbot-artifact",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: delivery || seg.text,
          ...(safe ? {
            fixSafety: "safe",
            actionType: "delete",
            suggestedReplacement: "",
            reason: "只去掉写给提问者的导语或收尾，保留正文。",
          } : {
            fixSafety: "manual",
            actionType: "prompt",
            reason: "助手的回话可能和读者需要的信息写在一起。",
            rewritePrompt: "只去掉助手对提问者说的话。写清谁要做什么，保留原有的期限、条件和例外。缺少依据的内容单列待确认。",
          }),
        });
        continue;
      }

      if (ZH_CUTOFF_OR_REFUSAL_RE.test(proseOnly)) {
        ctx.reportDefect({
          ruleId: "chatbot-cutoff-leak",
          severity: "error",
          targetId: seg.id,
          line: seg.line,
          originalQuote: seg.text,
          fixSafety: "manual",
          actionType: "prompt",
          reason: "正文中遗留了大模型知识截止说明或拒答套话。",
          rewritePrompt: "去掉模型的自述。保留已知事实。资料不足时，把要核实的问题另列，别猜答案。",
        });
      }
    }

    const ooxml = doc.ooxmlSignals || doc.artifacts?.ooxmlSignals;
    if (doc.format === "docx" && !(ooxml?.brokenFieldRefs?.length > 0)) {
      const refSources =
        (doc.paragraphs || []).length > 0 ? doc.paragraphs : doc.segments || [];
      for (const unit of refSources) {
        const text = String(unit.text || "").trim();
        const proseOnly = maskInlineCode(text);
        const refMatch = proseOnly.match(ZH_DOCX_BROKEN_FIELD_REF_RE);
        if (refMatch) {
          ctx.reportDefect({
            ruleId: "docx-broken-field-ref",
            severity: "error",
            targetId: unit.segmentIds?.[0] || unit.id || null,
            line: unit.line,
            originalQuote: text.slice(refMatch.index, refMatch.index + refMatch[0].length),
            fixSafety: "manual",
            actionType: "prompt",
            reason: "Word 文档正文中出现未解析成功的交叉引用或书签报错。",
            rewritePrompt: "修复或删去失效的 Word 交叉引用与书签域，并在导出前更新全部域。",
          });
        }
      }
    }
  },

  verifyFix(_issue, candidateText) {
    if (candidateText && ZH_WRAPPER_REGRESSION_RE.test(candidateText.trim())) {
      return {
        ok: false,
        reason: "改写文本中仍残留了面向提问者的 AI 助手寒暄交差句式。",
      };
    }
    return { ok: true };
  },
});
