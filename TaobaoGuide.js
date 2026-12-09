(function () {
  const isRequestPhase = typeof $response === "undefined" || !$response;
  const url = ($request && $request.url) ? $request.url : "";
  const lowerUrl = url.toLowerCase();

  if (isRequestPhase) {
    if (lowerUrl.includes("mtop.relationrecommend.newfacerecommend.recommend")) {
      const reqBody = ($request && typeof $request.body === "string") ? $request.body : "";
      let decoded = reqBody;
      try {
        if (decoded.includes("%")) decoded = decodeURIComponent(decoded);
      } catch (_) {}
      const nonHomeMatch = decoded.match(/recommend_(?:orderlist|orderdetail|pay_success|collection|cart|my_taobao|waitpay)[a-z0-9_]*/gi);
      if (nonHomeMatch && nonHomeMatch.length > 0) {
        const containers = {};
        const seen = new Set();
        for (let i = 0; i < nonHomeMatch.length; i++) {
          const cid = nonHomeMatch[i];
          if (seen.has(cid)) continue;
          seen.add(cid);
          containers[cid] = {
            base: {
              sections: [],
              pageParams: { isLastPage: "y" },
            },
          };
        }
        $done({
          response: {
            status: 200,
            headers: { "Content-Type": "application/json;charset=UTF-8" },
            body: JSON.stringify({
              api: "mtop.relationrecommend.newfacerecommend.recommend",
              data: { containers },
              ret: ["SUCCESS::调用成功"],
              v: "1.0",
            }),
          },
        });
        return;
      }
    }
    $done({});
    return;
  }

  if (!$response.body) {
    $done({});
    return;
  }

  const toBool = (v, def = true) => {
    if (v === undefined || v === null || v === "") return def;
    if (typeof v === "boolean") return v;
    const s = String(v).toLowerCase().trim();
    return s === "true" || s === "1" || s === "yes" || s === "on";
  };

  const ARG_KEYS = [
    "hide_home_icon_bar",
    "tab_hide_shangou",
    "tab_hide_guobu",
    "tab_hide_double12",
    "tab_hide_fliggy",
    "tab_hide_chuanda",
    "tab_hide_jujia",
    "tab_hide_meishi",
    "tab_hide_shuma",
    "tab_hide_xinpin",
    "tab_hide_yundong",
    "tab_hide_meizhuang",
    "tab_hide_huwai",
    "tab_hide_muying",
  ];

  function parseArgs() {
    const cfg = {};
    for (const k of ARG_KEYS) cfg[k] = true;
    if (typeof $argument === "undefined" || $argument === null) return cfg;
    if (Array.isArray($argument)) {
      for (let i = 0; i < ARG_KEYS.length && i < $argument.length; i++) {
        cfg[ARG_KEYS[i]] = toBool($argument[i], true);
      }
      return cfg;
    }
    if (typeof $argument === "object") {
      for (const k of ARG_KEYS) {
        if (k in $argument) cfg[k] = toBool($argument[k], true);
      }
      return cfg;
    }
    if (typeof $argument === "string") {
      const trimmed = $argument.trim();
      if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
        const parts = trimmed.slice(1, -1).split(",");
        for (let i = 0; i < ARG_KEYS.length && i < parts.length; i++) {
          cfg[ARG_KEYS[i]] = toBool(parts[i].trim().replace(/^["']|["']$/g, ""), true);
        }
        return cfg;
      }
      if (trimmed.includes("=")) {
        for (const pair of trimmed.split("&")) {
          const idx = pair.indexOf("=");
          if (idx > 0) {
            const k = decodeURIComponent(pair.slice(0, idx).trim());
            const v = decodeURIComponent(pair.slice(idx + 1).trim());
            if (k in cfg) cfg[k] = toBool(v, true);
          }
        }
        return cfg;
      }
    }
    return cfg;
  }

  const CFG = parseArgs();
  const rawBody = $response.body;

  function utf8ByteLength(str) {
    try {
      return unescape(encodeURIComponent(str)).length;
    } catch (_) {
      let bytes = 0;
      for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        if (c < 0x80) bytes += 1;
        else if (c < 0x800) bytes += 2;
        else if (c >= 0xd800 && c <= 0xdbff) {
          bytes += 4;
          i++;
        } else bytes += 3;
      }
      return bytes;
    }
  }

  function collectText(node, limit = 1600) {
    let out = "";
    function walk(obj, depth) {
      if (!obj || depth > 7 || out.length >= limit) return;
      if (typeof obj === "string") {
        if (obj.length > 0 && obj.length < 240) out += obj + " ";
      } else if (Array.isArray(obj)) {
        const n = Math.min(obj.length, 10);
        for (let i = 0; i < n; i++) {
          walk(obj[i], depth + 1);
          if (out.length >= limit) return;
        }
      } else if (typeof obj === "object") {
        for (const k in obj) {
          out += k + ":";
          walk(obj[k], depth + 1);
          if (out.length >= limit) return;
        }
      }
    }
    walk(node, 0);
    return out;
  }

  function shouldHideCategoryTab(tab) {
    if (!tab || typeof tab !== "object") return false;
    const tid = String(tab.tabId || "").toLowerCase();
    const txt = String(tab.text || "").trim();
    if (tid === "subscribe" || tid === "recommend") return false;
    if (CFG.tab_hide_shangou && (tid === "eleme" || txt.includes("闪购"))) return true;
    if (CFG.tab_hide_guobu && (tid === "zhengfubutie" || txt === "国补")) return true;
    if (CFG.tab_hide_double12 && (txt.includes("双12") || txt.includes("双11") || txt.includes("大促") || tid === "1000000100100614527")) return true;
    if (CFG.tab_hide_fliggy && (tid === "fliggy" || txt === "飞猪")) return true;
    if (CFG.tab_hide_chuanda && (tid === "pindao_0005" || txt === "穿搭")) return true;
    if (CFG.tab_hide_jujia && (tid === "pindao_0002" || txt === "居家")) return true;
    if (CFG.tab_hide_meishi && (tid === "pindao_meishi" || txt === "美食")) return true;
    if (CFG.tab_hide_shuma && (tid === "pindao_0010" || txt === "数码")) return true;
    if (CFG.tab_hide_xinpin && (tid === "newarrival" || txt === "新品")) return true;
    if (CFG.tab_hide_yundong && (tid === "pindao_0004" || txt === "运动")) return true;
    if (CFG.tab_hide_meizhuang && (tid === "pindao_0006" || txt === "美妆")) return true;
    if (CFG.tab_hide_huwai && (tid === "pindao_0003" || txt === "户外")) return true;
    if (CFG.tab_hide_muying && (tid === "pindao_0007" || txt === "母婴")) return true;
    return false;
  }

  function cleanCategoryTab(sec) {
    if (!sec || !sec.content || !sec.content.tabs || typeof sec.content.tabs !== "object") return false;
    const tabs = sec.content.tabs;
    const keys = Object.keys(tabs).sort((a, b) => Number(a) - Number(b));
    const kept = [];
    let removed = false;
    for (const k of keys) {
      const tb = tabs[k];
      if (shouldHideCategoryTab(tb)) {
        removed = true;
      } else {
        kept.push(tb);
      }
    }
    if (!removed) return false;
    const nextTabs = {};
    for (let i = 0; i < kept.length; i++) {
      nextTabs[String(i)] = kept[i];
    }
    sec.content.tabs = nextTabs;
    return true;
  }

  function cleanDXSearchBar(sec) {
    if (!sec || typeof sec !== "object") return false;
    let changed = false;
    if (sec.content && sec.content.searchText && typeof sec.content.searchText === "object") {
      const st = sec.content.searchText;
      for (const k in st) {
        const item = st[k];
        if (!item || typeof item !== "object") continue;
        if (typeof item.displayText === "string" && item.displayText.length > 0) {
          item.displayText = "";
          changed = true;
        }
        if (typeof item.searchText === "string" && item.searchText.length > 0) {
          item.searchText = "";
          changed = true;
        }
        if (typeof item.searchTextConfig === "string" && item.searchTextConfig.length > 2) {
          item.searchTextConfig = "{}";
          changed = true;
        }
      }
    }
    function walkClean(obj, depth) {
      if (!obj || depth > 7 || typeof obj !== "object") return;
      if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) walkClean(obj[i], depth + 1);
        return;
      }
      for (const k in obj) {
        const lk = k.toLowerCase();
        if (lk === "displaytext" || lk === "defaultword" || lk === "placeholder" ||
            lk === "showtext" || lk === "hint" || lk === "shadeword" || lk === "tagtext") {
          if (typeof obj[k] === "string" && obj[k].length > 0) {
            obj[k] = "";
            changed = true;
          }
        } else if (typeof obj[k] === "object") {
          walkClean(obj[k], depth + 1);
        }
      }
    }
    walkClean(sec, 0);
    return changed;
  }

  function isHomeJunkSection(sec) {
    if (!sec || typeof sec !== "object") return false;
    const bc = String(sec.sectionBizCode || "").toLowerCase();
    if (bc === "categorytab" || bc === "dxsearchbar" || bc === "mainandsubseparator") return false;

    const tplName = String((sec.template && sec.template.name) || "").toLowerCase();
    if (tplName.includes("wind_vane") || tplName.includes("rank_card") || tplName.includes("billboard") || tplName.includes("feedback_collection")) return true;
    if (bc.includes("ad_") || bc.includes("_ad") || bc.includes("brand_banner") || bc.includes("marketing_card") || bc.includes("rank") || bc.includes("billboard")) return true;
    if (CFG.hide_home_icon_bar && (bc.includes("icon_and_miniapp") || bc.includes("kingkong") || bc.includes("icon_slider"))) {
      return true;
    }
    if (bc.includes("recommend_gongge") || bc.includes("gongge_uone") || bc.includes("gongge") ||
        bc.includes("zhuhuichang") || bc.includes("recommend_zhengshi") ||
        bc.includes("huichang") || bc.includes("coupon") ||
        bc.includes("bottomfloat") || bc.includes("poplayer") || bc.includes("floatbar")) {
      return true;
    }

    const isGuessItem = bc.startsWith("home_") && bc.includes("guess");
    const s = collectText(sec, isGuessItem ? 600 : 1200);
    if (s.includes("热销榜") && s.includes("好评榜")) return true;
    if (s.includes("你可能喜欢：") || s.includes("你可能喜欢:")) return true;
    if (isGuessItem) {
      if (s.includes("\"x_ad\":\"1\"") || (s.includes("TMALL") && !s.includes("¥") && !s.includes("￥") && !s.includes("已售"))) return true;
      return false;
    }

    if (s.includes("已售") || s.includes("人付款") || s.includes("人收货")) return false;
    if ((s.includes("淘宝直播") && (s.includes("淘宝秒杀") || s.includes("百亿补贴") || s.includes("直播有好价"))) ||
        s.includes("频道专享红包") ||
        (s.includes("消费券") && (s.includes("去使用") || s.includes("立即使用") || s.includes("仅剩") || s.includes("待使用") || s.includes("叠加"))) ||
        (s.includes("立即使用") && (s.includes("¥") || s.includes("￥"))) ||
        s.includes("外卖红包")) {
      return true;
    }
    return false;
  }

  function rewriteNewDetailUrl(u) {
    if (typeof u !== "string") return null;
    if (!u.includes("newdetail.taobao.com")) return null;
    const m = u.match(/(?:[?&])(?:id|itemid|item_id)=(\d+)/i);
    if (!m) return null;
    return "https://item.taobao.com/item.htm?id=" + m[1];
  }

  function rewriteNewDetailInNode(node, depth) {
    if (!node || depth > 8 || typeof node !== "object") return false;
    let changed = false;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        if (rewriteNewDetailInNode(node[i], depth + 1)) changed = true;
      }
      return changed;
    }
    for (const k in node) {
      const v = node[k];
      if (typeof v === "string" && (k === "targetUrl" || k === "url") && v.includes("newdetail.taobao.com")) {
        const next = rewriteNewDetailUrl(v);
        if (next) {
          node[k] = next;
          changed = true;
        }
      } else if (v && typeof v === "object") {
        if (rewriteNewDetailInNode(v, depth + 1)) changed = true;
      }
    }
    return changed;
  }

  function purifyHomeJson(root) {
    let changed = false;
    const hasNewDetail = rawBody.includes("newdetail.taobao.com");
    if (root && root.data && root.data.containers && typeof root.data.containers === "object") {
      const conts = root.data.containers;
      for (const ck in conts) {
        const cobj = conts[ck];
        if (!cobj || typeof cobj !== "object") continue;
        for (const branch of ["base", "delta"]) {
          const b = cobj[branch];
          if (!b || typeof b !== "object") continue;
          if (Array.isArray(b.homePagePopDatas) && b.homePagePopDatas.length > 0) {
            b.homePagePopDatas = [];
            changed = true;
          }
          for (const pk of ["popDatas", "popData", "floatBar", "bottomBar", "couponFloat", "poplayer", "overlays"]) {
            if (b[pk]) {
              delete b[pk];
              changed = true;
            }
          }
          if (b.ext && typeof b.ext === "object") {
            if (b.ext.hasCouponSectionBizCode) {
              delete b.ext.hasCouponSectionBizCode;
              changed = true;
            }
            for (const ek in b.ext) {
              if (ek.endsWith("BackHomeExtPop") && b.ext[ek] !== "false") {
                b.ext[ek] = "false";
                changed = true;
              }
            }
          }
          if (!Array.isArray(b.sections)) continue;
          const next = [];
          for (let i = 0; i < b.sections.length; i++) {
            const sec = b.sections[i];
            const bc = String((sec && sec.sectionBizCode) || "").toLowerCase();
            if (bc === "categorytab") {
              if (cleanCategoryTab(sec)) changed = true;
              next.push(sec);
              continue;
            }
            if (bc === "dxsearchbar" || bc.includes("searchbar")) {
              if (cleanDXSearchBar(sec)) changed = true;
              next.push(sec);
              continue;
            }
            if (isHomeJunkSection(sec)) {
              changed = true;
              continue;
            }
            if (hasNewDetail && rewriteNewDetailInNode(sec, 0)) changed = true;
            next.push(sec);
          }
          b.sections = next;
        }
        if (cobj.ext && typeof cobj.ext === "object") {
          for (const ek of ["pop", "pops", "popData", "floatBar", "bottomBar", "couponFloat", "poplayer", "overlays"]) {
            if (cobj.ext[ek]) {
              delete cobj.ext[ek];
              changed = true;
            }
          }
        }
      }
    }
    if (root && root.data && typeof root.data === "object") {
      for (const k of ["pop", "pops", "popData", "floatBar", "bottomBar", "couponFloat", "poplayer", "overlays"]) {
        if (root.data[k]) {
          delete root.data[k];
          changed = true;
        }
      }
    }
    return changed;
  }

  function handleSSEBody(bodyText, handler, quickFilter) {
    const lineSep = bodyText.includes("\r\n") ? "\r\n" : "\n";
    const blockSep = lineSep + lineSep;
    const blocks = bodyText.split(blockSep);
    let anyChanged = false;
    let trailerIdx = -1;

    for (let i = 0; i < blocks.length; i++) {
      const blk = blocks[i];
      if (!blk) continue;
      if (blk.includes("event: trailer") || blk.includes("event:trailer")) {
        trailerIdx = i;
        continue;
      }
      const lines = blk.split(lineSep);
      for (let j = 0; j < lines.length; j++) {
        if (lines[j].startsWith("data:")) {
          const jsonStr = lines[j].slice(5).trim();
          if (jsonStr.startsWith("{")) {
            if (quickFilter && !quickFilter(jsonStr)) continue;
            try {
              const obj = JSON.parse(jsonStr);
              if (handler(obj)) {
                lines[j] = "data: " + JSON.stringify(obj);
                anyChanged = true;
              }
            } catch (_) {}
          }
        }
      }
      blocks[i] = lines.join(lineSep);
    }

    if (!anyChanged) return null;

    if (trailerIdx >= 0) {
      const beforeTrailer = blocks.slice(0, trailerIdx).join(blockSep) + blockSep;
      const newByteLen = utf8ByteLength(beforeTrailer);
      const tLines = blocks[trailerIdx].split(lineSep);
      for (let j = 0; j < tLines.length; j++) {
        if (tLines[j].startsWith("data:")) {
          const tStr = tLines[j].slice(5).trim();
          try {
            const tObj = JSON.parse(tStr);
            if (tObj && typeof tObj["x-bin-length"] !== "undefined") {
              tObj["x-bin-length"] = String(newByteLen);
              tLines[j] = "data: " + JSON.stringify(tObj);
            }
          } catch (_) {}
        }
      }
      blocks[trailerIdx] = tLines.join(lineSep);
    }

    return blocks.join(blockSep);
  }

  function processSingleJson(handler) {
    try {
      const root = JSON.parse(rawBody);
      if (handler(root)) {
        $done({ body: JSON.stringify(root) });
        return true;
      }
    } catch (_) {}
    return false;
  }

  if (lowerUrl.includes("mtop.taobao.wireless.home.awesome.recommend")) {
    try {
      const root = JSON.parse(rawBody);
      if (root && root.data && root.data.containers && typeof root.data.containers === "object") {
        let changed = false;
        for (const ck in root.data.containers) {
          const lck = ck.toLowerCase();
          if (lck.includes("cart") || lck.includes("orderlist") || lck.includes("orderdetail") ||
              lck.includes("pay_success") || lck.includes("collection") || lck.includes("my_taobao") ||
              lck.includes("waitpay") || lck.includes("order")) {
            const c = root.data.containers[ck];
            if (c && c.base) {
              c.base.sections = [];
              if (c.base.pageParams) c.base.pageParams.isLastPage = "y";
              changed = true;
            }
            if (c && c.delta) {
              c.delta.sections = [];
              changed = true;
            }
          }
        }
        if (changed) {
          $done({ body: JSON.stringify(root) });
          return;
        }
      }
    } catch (_) {}
    $done({});
    return;
  }

  if (lowerUrl.includes("mtop.taobao.wireless.home.") || lowerUrl.includes("newface.awesome") || lowerUrl.includes("newface.stream")) {
    if (rawBody.startsWith("id:") || rawBody.includes("\nevent:") || rawBody.includes("\r\nevent:")) {
      const out = handleSSEBody(rawBody, purifyHomeJson);
      if (out) { $done({ body: out }); return; }
    } else {
      if (processSingleJson(purifyHomeJson)) return;
    }
    $done({});
    return;
  }

  if (lowerUrl.includes("mtop.relationrecommend.newfacerecommend.recommend")) {
    if (rawBody.includes("recommend_orderlist") || rawBody.includes("recommend_orderdetail") ||
        rawBody.includes("recommend_pay_success") || rawBody.includes("recommend_collection") ||
        rawBody.includes("recommend_cart") || rawBody.includes("recommend_my_taobao") ||
        rawBody.includes("recommend_waitpay") || rawBody.includes("recommend_order")) {
      if (processSingleJson((root) => {
        if (!root || !root.data || !root.data.containers || typeof root.data.containers !== "object") return false;
        let changed = false;
        for (const ck of Object.keys(root.data.containers)) {
          const lck = ck.toLowerCase();
          if (lck.includes("orderlist") || lck.includes("orderdetail") ||
              lck.includes("pay_success") || lck.includes("collection") ||
              lck.includes("cart") || lck.includes("my_taobao") ||
              lck.includes("waitpay") || lck.includes("order")) {
            const c = root.data.containers[ck];
            if (c && c.base) {
              c.base.sections = [];
              if (c.base.pageParams) c.base.pageParams.isLastPage = "y";
              changed = true;
            }
            if (c && c.delta) {
              c.delta.sections = [];
              changed = true;
            }
          }
        }
        return changed;
      })) return;
    }
    if (rawBody.includes("newdetail.taobao.com") || rawBody.includes("你可能喜欢")) {
      if (processSingleJson((root) => {
        let changed = rewriteNewDetailInNode(root, 0);
        if (root && root.data && root.data.containers && typeof root.data.containers === "object") {
          for (const ck in root.data.containers) {
            const c = root.data.containers[ck];
            if (!c) continue;
            for (const br of ["base", "delta"]) {
              if (c[br] && Array.isArray(c[br].sections)) {
                const before = c[br].sections.length;
                c[br].sections = c[br].sections.filter((sec) => {
                  const t = collectText(sec, 600);
                  return !(t.includes("你可能喜欢：") || t.includes("你可能喜欢:"));
                });
                if (c[br].sections.length !== before) changed = true;
              }
            }
          }
        }
        return changed;
      })) return;
    }
    $done({});
    return;
  }

  $done({});
})();
