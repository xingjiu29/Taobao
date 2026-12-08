(function () {
  if (typeof $response === "undefined" || !$response || !$response.body) {
    $done({});
    return;
  }

  const arg = typeof $argument === "object" && $argument ? $argument : {};
  const toBool = (v, def = true) => {
    if (v === undefined || v === null || v === "") return def;
    if (typeof v === "boolean") return v;
    const s = String(v).toLowerCase().trim();
    return s === "true" || s === "1" || s === "yes" || s === "on";
  };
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

  function collectText(node, limit = 1200) {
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

  function isHomeJunkSection(sec) {
    if (!sec || typeof sec !== "object") return false;
    const s = collectText(sec, 1500);
    const ls = s.toLowerCase();
    if (s.includes("已售") || s.includes("人付款") || s.includes("人收货")) {
      return false;
    }
    if (cfg.hideHomeLiveSeckill) {
      if ((s.includes("淘宝直播") && s.includes("淘宝秒杀")) ||
          (s.includes("直播有好价") && s.includes("抢5元红包")) ||
          s.includes("直播价") || s.includes("秒杀价") ||
          ls.includes("taolive") && ls.includes("seckill")) {
        return true;
      }
    }
    if (cfg.hideHomeCouponBar) {
      if ((s.includes("消费券") && (s.includes("去使用") || s.includes("立即使用") || s.includes("仅剩") || s.includes("待使用"))) ||
          (s.includes("立即使用") && (s.includes("¥") || s.includes("￥"))) ||
          s.includes("外卖红包") || s.includes("12月8日外卖") ||
          ls.includes("bottomfloat") || ls.includes("couponbar") || ls.includes("poplayer")) {
        return true;
      }
    }
    return false;
  }

  function cleanHomeSearchBar(node, depth = 0) {
    if (!node || depth > 8 || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) cleanHomeSearchBar(node[i], depth + 1);
      return;
    }
    for (const k in node) {
      const lk = k.toLowerCase();
      if (lk === "searchtext" || lk === "defaultword" || lk === "placeholder" ||
          lk === "showtext" || lk === "displaytext" || lk === "hint" || lk === "shadeword") {
        if (typeof node[k] === "string") node[k] = "";
      } else if ((lk.includes("searchbar") || lk.includes("searchbox") || lk.includes("shade")) &&
                 Array.isArray(node[k])) {
        node[k] = [];
      } else if (typeof node[k] === "object") {
        cleanHomeSearchBar(node[k], depth + 1);
      }
    }
  }

  function purifyHomeJson(root) {
    let changed = false;
    function walk(obj, depth) {
      if (!obj || depth > 9 || typeof obj !== "object") return obj;
      if (Array.isArray(obj)) {
        const out = [];
        for (let i = 0; i < obj.length; i++) {
          const item = obj[i];
          if (item && typeof item === "object" && !Array.isArray(item) && isHomeJunkSection(item)) {
            changed = true;
            continue;
          }
          out.push(walk(item, depth + 1));
        }
        return out;
      }
      if (cfg.hideHomeSearchWord) {
        for (const k in obj) {
          const lk = k.toLowerCase();
          if (lk.includes("searchbar") || lk.includes("search_bar") || lk.includes("searchbox") || lk.includes("shadeword")) {
            cleanHomeSearchBar(obj[k], 0);
            changed = true;
          }
        }
      }
      if (cfg.hideHomeCouponBar) {
        for (const k of ["pop", "pops", "popData", "floatBar", "bottomBar", "couponFloat", "poplayer", "overlays"]) {
          if (obj[k]) {
            const txt = collectText(obj[k], 400);
            if (txt.includes("消费券") || txt.includes("外卖红包") || txt.includes("去使用") || txt.includes("立即使用")) {
              delete obj[k];
              changed = true;
            }
          }
        }
      }
      if (obj.data && typeof obj.data === "object" && obj.hierarchy && obj.hierarchy.structure) {
        const removed = new Set();
        for (const k in obj.data) {
          if (isHomeJunkSection(obj.data[k])) {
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
        obj[k] = walk(obj[k], depth + 1);
      }
      return obj;
    }
    walk(root, 0);
    return changed;
  }

  function isMineProtected(s) {
    return (
      s.includes("我的订单") || s.includes("待付款") || s.includes("待发货") ||
      s.includes("待收货") || s.includes("待评价") || s.includes("退款/售后") ||
      s.includes("我的消费明细") || s.includes("关注店铺") ||
      (s.includes("快递") && s.includes("收藏") && s.includes("足迹"))
    );
  }

  function isMineJunkCard(card, keyName = "") {
    if (!card || typeof card !== "object") return false;
    const s = collectText(card, 1400);
    const lk = keyName.toLowerCase();
    if ((s.includes("红包待使用") || s.includes("后失效")) && s.includes("去使用") && !s.includes("我的订单")) {
      return true;
    }
    if (isMineProtected(s)) return false;
    if (s.includes("芭芭农场") || s.includes("红包签到") || s.includes("连连消") ||
        (s.includes("领淘金币") && s.includes("游戏中心")) ||
        lk.includes("game") || lk.includes("farm") || lk.includes("entertain")) {
      return true;
    }
    if (s.includes("领券中心") || s.includes("鲜食加补券") || s.includes("苹果加补券") ||
        (s.includes("消费券") && s.includes("店铺优惠券") && s.includes("去领取")) ||
        lk.includes("couponcenter") || lk.includes("coupon_center") || lk.includes("voucher_center")) {
      return true;
    }
    if (s.includes("猜你喜欢") || s.includes("社区广场") ||
        lk.includes("recommend") || lk.includes("guess") || lk.includes("waterfall") || lk.includes("community")) {
      return true;
    }
    return false;
  }

  function purifyMineJson(root) {
    if (!cfg.hideMineClean) return false;
    let changed = false;
    function walk(obj, depth) {
      if (!obj || depth > 9 || typeof obj !== "object") return obj;
      if (Array.isArray(obj)) {
        const out = [];
        for (let i = 0; i < obj.length; i++) {
          const item = obj[i];
          if (item && typeof item === "object" && !Array.isArray(item) && isMineJunkCard(item, "")) {
            changed = true;
            continue;
          }
          out.push(walk(item, depth + 1));
        }
        return out;
      }
      for (const k in obj) {
        const v = obj[k];
        if (v && typeof v === "object" && !Array.isArray(v)) {
          const s = collectText(v, 300);
          if ((s.includes("红包待使用") || (s.includes("后失效") && s.includes("去使用"))) &&
              !s.includes("我的消费明细") && !s.includes("我的订单")) {
            delete obj[k];
            changed = true;
            continue;
          }
        }
      }
      if (obj.data && typeof obj.data === "object" && obj.hierarchy && obj.hierarchy.structure) {
        const removed = new Set();
        for (const k in obj.data) {
          if (isMineJunkCard(obj.data[k], k)) {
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
        obj[k] = walk(obj[k], depth + 1);
      }
      return obj;
    }
    walk(root, 0);
    return changed;
  }

  function purifyCartBagJson(root) {
    if (!cfg.hideCartFeed) return false;
    let changed = false;
    function walk(obj, depth) {
      if (!obj || depth > 9 || typeof obj !== "object") return obj;
      if (Array.isArray(obj)) {
        return obj.map((el) => walk(el, depth + 1));
      }
      for (const k in obj) {
        const lk = k.toLowerCase();
        if (lk.includes("recommend") || lk.includes("guessyoulike") || lk.includes("waterfall")) {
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
        cleanHomeSearchBar(root, 0);
        changed = true;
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

    if ((cfg.hideCartFeed || cfg.hideMineClean) && lowerUrl.includes("relationrecommend")) {
      if (!lowerUrl.includes("home.newface")) {
        root.data = {};
        changed = true;
      }
    }
    return changed;
  }

  function processSingleJsonObject(obj) {
    if (!obj || typeof obj !== "object") return false;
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

  try {
    const obj = JSON.parse(rawBody);
    if (processSingleJsonObject(obj)) {
      $done({ body: JSON.stringify(obj) });
      return;
    }
    $done({});
    return;
  } catch (e) {
    let modified = false;
    const updated = rawBody.replace(/(\{"api":"mtop\.[^]*?"v":"[^"]+"\})/g, (match) => {
      try {
        const chunk = JSON.parse(match);
        if (processSingleJsonObject(chunk)) {
          modified = true;
          return JSON.stringify(chunk);
        }
      } catch (_) {}
      return match;
    });
    if (modified) {
      $done({ body: updated });
      return;
    }
    $done({});
  }
})();
