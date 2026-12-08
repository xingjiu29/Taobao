(function () {
  if (typeof $response === "undefined" || !$response || !$response.body) {
    $done({});
    return;
  }

  const toBool = (v, def = true) => {
    if (v === undefined || v === null || v === "") return def;
    if (typeof v === "boolean") return v;
    const s = String(v).toLowerCase().trim();
    return s === "true" || s === "1" || s === "yes" || s === "on";
  };

  function parseLoonArgs() {
    const keys = [
      "hide_home_live_seckill",
      "hide_home_coupon_bar",
      "hide_home_search_word",
      "hide_search_discover",
      "hide_cart_feed",
      "hide_mine_clean",
    ];
    const out = {};
    if (typeof $argument === "undefined" || $argument === null) return out;
    if (Array.isArray($argument)) {
      for (let i = 0; i < keys.length && i < $argument.length; i++) {
        out[keys[i]] = $argument[i];
      }
      return out;
    }
    if (typeof $argument === "object") return $argument;
    if (typeof $argument === "string") {
      const trimmed = $argument.trim();
      if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
        const parts = trimmed.slice(1, -1).split(",");
        for (let i = 0; i < keys.length && i < parts.length; i++) {
          out[keys[i]] = parts[i].trim().replace(/^["']|["']$/g, "");
        }
        return out;
      }
      if (trimmed.includes("=")) {
        for (const pair of trimmed.split("&")) {
          const idx = pair.indexOf("=");
          if (idx > 0) out[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
        }
      }
    }
    return out;
  }

  const arg = parseLoonArgs();
  const cfg = {
    hideHomeLiveSeckill: toBool(arg.hide_home_live_seckill, true),
    hideHomeCouponBar:   toBool(arg.hide_home_coupon_bar, true),
    hideHomeSearchWord:  toBool(arg.hide_home_search_word, true),
    hideSearchDiscover:  toBool(arg.hide_search_discover, true),
    hideCartFeed:        toBool(arg.hide_cart_feed, true),
    hideMineClean:       toBool(arg.hide_mine_clean, true),
  };

  const url = ($request && $request.url) ? $request.url : "";
  const lowerUrl = url.toLowerCase();
  const rawBody = $response.body;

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

  function stripStructureKeys(node, removedSet) {
    if (!node || removedSet.size === 0) return node;
    if (Array.isArray(node)) {
      return node
        .filter((el) => !(typeof el === "string" && removedSet.has(el)))
        .map((el) => stripStructureKeys(el, removedSet));
    }
    if (typeof node === "object") {
      const res = {};
      for (const k in node) {
        if (removedSet.has(k)) continue;
        res[k] = stripStructureKeys(node[k], removedSet);
      }
      return res;
    }
    return node;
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
          try {
            const cfgObj = JSON.parse(item.searchTextConfig);
            cfgObj.displayText = "";
            cfgObj.searchText = "";
            cfgObj.iconUrl = "";
            cfgObj.darkIconUrl = "";
            item.searchTextConfig = JSON.stringify(cfgObj);
            changed = true;
          } catch (_) {}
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
            lk === "showtext" || lk === "hint" || lk === "shadeword") {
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
    if (bc.startsWith("home_") && bc.includes("guess")) return false;
    if (bc === "categorytab" || bc === "dxsearchbar" || bc === "mainandsubseparator") return false;

    if (cfg.hideHomeLiveSeckill) {
      if (bc.includes("recommend_gongge") || bc.includes("gongge_uone") || bc.includes("gongge")) {
        return true;
      }
    }
    if (cfg.hideHomeCouponBar) {
      if (bc.includes("zhuhuichang") || bc.includes("recommend_zhengshi") ||
          bc.includes("huichang") || bc.includes("coupon") ||
          bc.includes("bottomfloat") || bc.includes("poplayer") || bc.includes("floatbar")) {
        return true;
      }
    }

    const s = collectText(sec, 1600);
    if (s.includes("已售") || s.includes("人付款") || s.includes("人收货")) return false;
    if (cfg.hideHomeLiveSeckill) {
      if ((s.includes("淘宝直播") && (s.includes("淘宝秒杀") || s.includes("百亿补贴") || s.includes("直播有好价"))) ||
          s.includes("频道专享红包")) {
        return true;
      }
    }
    if (cfg.hideHomeCouponBar) {
      if ((s.includes("消费券") && (s.includes("去使用") || s.includes("立即使用") || s.includes("仅剩") || s.includes("待使用") || s.includes("叠加"))) ||
          (s.includes("立即使用") && (s.includes("¥") || s.includes("￥"))) ||
          s.includes("外卖红包")) {
        return true;
      }
    }
    return false;
  }

  function purifyHomeJson(root) {
    let changed = false;
    if (root && root.data && root.data.containers && typeof root.data.containers === "object") {
      const conts = root.data.containers;
      for (const ck in conts) {
        const cobj = conts[ck];
        if (!cobj || typeof cobj !== "object") continue;
        for (const branch of ["base", "delta"]) {
          const b = cobj[branch];
          if (!b || !Array.isArray(b.sections)) continue;
          const next = [];
          for (let i = 0; i < b.sections.length; i++) {
            const sec = b.sections[i];
            const bc = String((sec && sec.sectionBizCode) || "").toLowerCase();
            if (cfg.hideHomeSearchWord && (bc === "dxsearchbar" || bc.includes("searchbar"))) {
              if (cleanDXSearchBar(sec)) changed = true;
              next.push(sec);
              continue;
            }
            if (isHomeJunkSection(sec)) {
              changed = true;
              continue;
            }
            next.push(sec);
          }
          b.sections = next;
        }
        if (cfg.hideHomeCouponBar && cobj.ext && typeof cobj.ext === "object") {
          for (const ek of ["pop", "pops", "popData", "floatBar", "bottomBar", "couponFloat", "poplayer", "overlays"]) {
            if (cobj.ext[ek]) {
              delete cobj.ext[ek];
              changed = true;
            }
          }
        }
      }
    }
    if (cfg.hideHomeCouponBar && root && root.data && typeof root.data === "object") {
      for (const k of ["pop", "pops", "popData", "floatBar", "bottomBar", "couponFloat", "poplayer", "overlays"]) {
        if (root.data[k]) {
          delete root.data[k];
          changed = true;
        }
      }
    }
    return changed;
  }

  const MINE_BLOCK_MODULES = new Set([
    "gameepochmodule2026",
    "gamemodule",
    "couponcardmodule",
    "couponcardmoduledx",
    "recommendmodule",
    "guessmodule",
    "communitymodule",
  ]);

  function isBlockedMineModuleName(name) {
    if (!name) return false;
    const ln = String(name).toLowerCase();
    if (MINE_BLOCK_MODULES.has(ln)) return true;
    return (
      ln.includes("gameepoch") ||
      ln.includes("couponcard") ||
      ln.includes("recommend") ||
      ln.includes("guessyoulike") ||
      ln.includes("community")
    );
  }

  function purifyMineJson(root) {
    if (!cfg.hideMineClean || !root || !root.data || typeof root.data !== "object") return false;
    let changed = false;
    const d = root.data;

    if (d.pagebackContext && Array.isArray(d.pagebackContext.components)) {
      const before = d.pagebackContext.components.length;
      d.pagebackContext.components = d.pagebackContext.components.filter((c) => !isBlockedMineModuleName(c));
      if (d.pagebackContext.components.length !== before) changed = true;
    }

    if (Array.isArray(d.hierarchy)) {
      for (let i = 0; i < d.hierarchy.length; i++) {
        const group = d.hierarchy[i];
        if (Array.isArray(group)) {
          const before = group.length;
          d.hierarchy[i] = group.filter((m) => {
            if (!m || typeof m !== "object") return true;
            const mn = m.moduleName || m.name || m.id || "";
            return !isBlockedMineModuleName(mn);
          });
          if (d.hierarchy[i].length !== before) changed = true;
        } else if (group && typeof group === "object") {
          const mn = group.moduleName || group.name || group.id || "";
          if (isBlockedMineModuleName(mn)) {
            d.hierarchy[i] = null;
            changed = true;
          }
        }
      }
      d.hierarchy = d.hierarchy.filter((g) => g !== null && !(Array.isArray(g) && g.length === 0));
    }

    function walkMine(obj, depth) {
      if (!obj || depth > 10 || typeof obj !== "object") return obj;
      if (Array.isArray(obj)) {
        const out = [];
        for (let i = 0; i < obj.length; i++) {
          const it = obj[i];
          if (it && typeof it === "object" && !Array.isArray(it)) {
            const bt = String(it.bizType || "").toLowerCase();
            const ce = String(it.clickEventName || "").toLowerCase();
            const et = String(it.endText || "");
            const mn = String(it.moduleName || it.name || "");
            if (isBlockedMineModuleName(mn) ||
                bt === "latourbenefit" ||
                ce.startsWith("openbenefitbar") ||
                (et.includes("消费券待使用") || et.includes("红包待使用"))) {
              changed = true;
              continue;
            }
          }
          out.push(walkMine(it, depth + 1));
        }
        return out;
      }
      for (const k in obj) {
        if (isBlockedMineModuleName(k)) {
          delete obj[k];
          changed = true;
          continue;
        }
        const v = obj[k];
        if (v && typeof v === "object" && !Array.isArray(v)) {
          const bt = String(v.bizType || "").toLowerCase();
          const ce = String(v.clickEventName || "").toLowerCase();
          const et = String(v.endText || "");
          if (bt === "latourbenefit" ||
              ce.startsWith("openbenefitbar") ||
              et.includes("消费券待使用") ||
              et.includes("红包待使用")) {
            delete obj[k];
            changed = true;
            continue;
          }
        }
        obj[k] = walkMine(v, depth + 1);
      }
      return obj;
    }
    walkMine(d, 0);
    return changed;
  }

  function purifyCartBagJson(root) {
    if (!cfg.hideCartFeed || !root || typeof root !== "object") return false;
    let changed = false;

    function isCartCouponComponent(v, keyName) {
      if (!v || typeof v !== "object") return false;
      const lk = String(keyName || "").toLowerCase();
      if (lk.includes("item_") || lk.includes("shop_") || lk.includes("bundle_") || lk.includes("submit") || lk.includes("footer")) {
        return false;
      }
      const s = collectText(v, 500);
      return (
        s.includes("家电数码券待领取") ||
        s.includes("消费券待使用") ||
        s.includes("消费券待领取") ||
        s.includes("待领优惠券") ||
        (s.includes("领950元") && s.includes("待领取"))
      );
    }

    function walk(obj, depth) {
      if (!obj || depth > 10 || typeof obj !== "object") return obj;
      if (Array.isArray(obj)) {
        return obj.map((el) => walk(el, depth + 1));
      }
      if (obj.data && typeof obj.data === "object" && obj.hierarchy && obj.hierarchy.structure) {
        const removed = new Set();
        for (const k in obj.data) {
          const lk = k.toLowerCase();
          if (lk.includes("recommend") || lk.includes("guessyoulike") || lk.includes("waterfall") ||
              isCartCouponComponent(obj.data[k], k)) {
            removed.add(k);
            delete obj.data[k];
            changed = true;
          }
        }
        if (removed.size > 0) {
          obj.hierarchy = stripStructureKeys(obj.hierarchy, removed);
        }
      }
      for (const k in obj) {
        if (k === "hierarchy") continue;
        const lk = k.toLowerCase();
        if (lk.includes("recommend") || lk.includes("guessyoulike") || lk.includes("waterfall")) {
          delete obj[k];
          changed = true;
          continue;
        }
        if (isCartCouponComponent(obj[k], k)) {
          if (obj[k].fields && typeof obj[k].fields === "object") {
            obj[k].fields.visible = false;
          }
          delete obj[k];
          changed = true;
          continue;
        }
        obj[k] = walk(obj[k], depth + 1);
      }
      return obj;
    }
    walk(root, 0);
    return changed;
  }

  function purifyRecommendOrSearchJson(root) {
    let changed = false;
    const fullText = collectText(root, 2000);
    const isSearchDiscover =
      fullText.includes("猜你想搜") || fullText.includes("会买的人都在看") ||
      fullText.includes("好评榜") || fullText.includes("店铺榜") ||
      fullText.includes("热卖榜") || fullText.includes("回购榜") ||
      lowerUrl.includes("wsearch.commonapi") || lowerUrl.includes("wsearch.suggest");

    if (isSearchDiscover) {
      if (cfg.hideHomeSearchWord) {
        if (cleanDXSearchBar(root)) changed = true;
      }
      if (cfg.hideSearchDiscover && root.data && typeof root.data === "object") {
        const d = root.data;
        for (const k in d) {
          const lk = k.toLowerCase();
          if (lk.includes("history")) continue;
          const v = d[k];
          const txt = collectText(v, 500);
          if (txt.includes("猜你想搜") || txt.includes("会买的人都在看") ||
              txt.includes("好评榜") || txt.includes("店铺榜") ||
              txt.includes("热卖榜") || txt.includes("回购榜") ||
              lk.includes("hot") || lk.includes("rank") || lk.includes("discover") ||
              lk.includes("guess") || lk.includes("find") || lk.includes("tab") || lk.includes("result")) {
            if (Array.isArray(v)) {
              d[k] = v.filter((it) => {
                const itTxt = collectText(it, 300);
                return itTxt.includes("历史搜索") || itTxt.includes("搜索历史");
              });
              changed = true;
            } else if (v && typeof v === "object" && !txt.includes("历史搜索")) {
              d[k] = {};
              changed = true;
            }
          }
        }
      }
      return changed;
    }

    if ((cfg.hideCartFeed || cfg.hideMineClean) &&
        (lowerUrl.includes("relationrecommend") || lowerUrl.includes("wireless.home.awesome.recommend"))) {
      root.data = {};
      changed = true;
    }
    return changed;
  }

  function processSingleJsonObject(obj) {
    if (!obj || typeof obj !== "object") return false;
    if (lowerUrl.includes("wireless.home.awesome.recommend")) {
      return purifyRecommendOrSearchJson(obj);
    }
    if (lowerUrl.includes("wireless.home.")) {
      return purifyHomeJson(obj);
    }
    if (lowerUrl.includes("mclaren") || lowerUrl.includes("mytaobao")) {
      return purifyMineJson(obj);
    }
    if (lowerUrl.includes("trade.query.bag") || lowerUrl.includes("trade.update.bag")) {
      return purifyCartBagJson(obj);
    }
    return purifyRecommendOrSearchJson(obj);
  }

  if (rawBody.includes("event: resp") || rawBody.startsWith("id:") || rawBody.includes("\ndata: {")) {
    let modified = false;
    const lines = rawBody.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith("data:")) {
        const prefix = line.startsWith("data: ") ? "data: " : "data:";
        const payload = line.slice(prefix.length).trim();
        if (payload.startsWith("{") && payload.endsWith("}")) {
          try {
            const obj = JSON.parse(payload);
            if (processSingleJsonObject(obj)) {
              lines[i] = prefix + JSON.stringify(obj);
              modified = true;
            }
          } catch (_) {}
        }
      }
    }
    if (modified) {
      $done({ body: lines.join("\n") });
      return;
    }
    $done({});
    return;
  }

  try {
    const obj = JSON.parse(rawBody);
    if (processSingleJsonObject(obj)) {
      $done({ body: JSON.stringify(obj) });
      return;
    }
    $done({});
  } catch (_) {
    $done({});
  }
})();
