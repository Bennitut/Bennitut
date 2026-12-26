import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { Badge, Button, Card, Chip, ChipRow, ErrorText, HeroCard, IconBubble, Muted, ProgressBar, Screen, useAppTheme } from "../../components/ui";
import { CATEGORY_EMOJI, CATEGORY_ORDER, ingredientEmoji } from "../../lib/emoji";
import { api, hasServer } from "../../lib/api";
import { weekOfDay } from "../../lib/catalog";
import { confirmAction } from "../../lib/confirmDialog";
import { addDays, daysBetween, formatDay } from "../../lib/dates";
import { today } from "../../lib/pantry";
import { useI18n } from "../../lib/i18n";
import { canCheckOrder, checkedToBook, shoppingKey } from "../../lib/shopping";
import { extraLines, type ExtraLine } from "../../lib/shoppingExtras";
import { isDefaultOrder, moveCategory, shopGroups, shopOrder, shopSorted, type Category } from "../../lib/shopOrder";
import { useStore } from "../../lib/store";
import type { DeliveryProviderInfo } from "../../lib/types";

export default function ShoppingScreen() {
  const { categories, colors, styles } = useAppTheme();
  const { plan, orders, saveOrder, receiveOrder, ingredients, settings, shoppingChecked, shoppingBooked, shoppingExtras, toggleShoppingItem, bookCheckedShopping } = useStore();
  const [leftoversOpen, setLeftoversOpen] = useState(false);
  /** „🏪 Reihenfolge im Laden“ aufgeklappt (V5.4). */
  const [orderOpen, setOrderOpen] = useState(false);
  /** Wie viele Zeilen der letzte Tipp auf „Abgehaktes in den Vorrat“ gebucht hat (für die Bestätigung). */
  const [bookedNow, setBookedNow] = useState<number | null>(null);
  const i18n = useI18n();
  const { t } = i18n;
  const [providers, setProviders] = useState<DeliveryProviderInfo[]>([]);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  /** Fehler beim Bestellen (unter „Liefern lassen“) bzw. beim Prüfen des Status (unter „Bestellungen“). */
  const [orderError, setOrderError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const todayIndex = plan ? daysBetween(plan.startDate, today()) : 0;
  const [selectedWeek, setSelectedWeek] = useState(() => weekOfDay(Math.min(Math.max(0, todayIndex), 29)));
  const week = plan?.weeks[Math.min(selectedWeek, (plan?.weeks.length ?? 1) - 1)];

  useEffect(() => {
    // „Liefern lassen“ gibt es nur mit einem Anbieter des Servers (Backlog V0.1 Teil 3: einen echten gibt es noch nicht,
    // den Demo-Anbieter nur mit DELIVERY_DEMO=1). Ohne Server oder ohne Antwort also keine Karte – auch kein Fehler.
    if (!hasServer()) return;
    api
      .providers()
      .then((list) => {
        setProviders(list);
        setProviderId((current) => current ?? list[0]?.id ?? null);
      })
      .catch(() => setProviders([]));
  }, [i18n]);

  const byName = (a: { ingredientId: string }, b: { ingredientId: string }) =>
    i18n.ingredientName(a.ingredientId).localeCompare(i18n.ingredientName(b.ingredientId), i18n.language);
  const categoryOf = (item: { ingredientId: string }) => ingredients.get(item.ingredientId)?.category;
  // Bereiche in der Reihenfolge des Ladens (V5.4, lib/shopOrder.ts); ohne eigene Reihenfolge frisch zuerst.
  const order = shopOrder(settings);
  const toBuy = (week?.shoppingList.filter((i) => i.packs > 0) ?? []).sort(byName);
  const weekIndex = plan && week ? plan.weeks.indexOf(week) : 0;
  const checkKey = (ingredientId: string) => shoppingKey(weekIndex, ingredientId);
  const isChecked = (item: { ingredientId: string }) => shoppingChecked.includes(checkKey(item.ingredientId));
  const checkedCount = toBuy.filter(isChecked).length;
  // Zeilen „Zusätzlich“ (V5.2 Teil 4): unabhängig von Plan und Woche, nach Bereich wie im Laden, dann nach Namen;
  // Abgehaktes unten.
  const extras = shopSorted(extraLines(shoppingExtras, ingredients).sort(byName), categoryOf, (line) => line.checked, order);
  // Abgehakt, aber noch nicht im Vorrat – das bucht der Knopf unter der Liste (mit den abgehakten Zeilen „Zusätzlich“).
  const toBook =
    (week ? checkedToBook(week.shoppingList, weekIndex, shoppingChecked, shoppingBooked).keys.length : 0) + extras.filter((e) => e.checked && e.packs > 0).length;
  const bookNote =
    toBook > 0
      ? t("shopping.bookHint")
      : bookedNow
        ? t("shopping.booked", { n: bookedNow })
        : checkedCount > 0
          ? t("shopping.allBooked")
          : t("shopping.bookHint");
  const bookChecked = () => {
    bookCheckedShopping(plan && week ? weekIndex : null);
    setBookedNow(toBook);
  };
  // In jedem Bereich zuerst, was noch fehlt; ganz abgehakte Bereiche rutschen ans Ende.
  const groups = shopGroups(toBuy, categoryOf, isChecked, order);

  // Reste nach der Woche: angebrochen, deshalb zählt die kürzere Haltbarkeit nach dem Öffnen.
  const carryOver = (week?.shoppingList.filter((i) => i.durable && i.leftover > 0 && i.packs > 0) ?? [])
    .map((item) => {
      const ingredient = ingredients.get(item.ingredientId);
      const shelfLife = ingredient ? Math.min(ingredient.shelfLifeDays, ingredient.openedShelfLifeDays ?? Infinity) : 0;
      return { item, daysLeft: Math.max(0, shelfLife - (week?.days ?? 7)) };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);

  // Der Demo-Anbieter ist übersetzt; echte Anbieter heißen überall gleich.
  const providerName = (p: DeliveryProviderInfo) => (p.id === "demo" ? t("shopping.providers.demo") : p.name);
  const providerDescription = (p: DeliveryProviderInfo) => (p.id === "demo" ? t("shopping.providers.demoDescription") : p.description);

  const placeOrder = async () => {
    if (!providerId || toBuy.length === 0) return;
    setLoading(true);
    setOrderError(null);
    try {
      const order = await api.order(providerId, toBuy);
      // Die Woche merken: Was davon schon über „Abgehaktes in den Vorrat“ gebucht ist, kommt bei der Lieferung nicht doppelt.
      saveOrder(plan ? { ...order, forWeek: { planStart: plan.startDate, week: weekIndex } } : order);
      if (order.checkoutUrl) await Linking.openURL(order.checkoutUrl);
    } catch (e) {
      setOrderError(i18n.error(e));
    } finally {
      setLoading(false);
    }
  };

  // Gelieferte Bestellungen werden genau einmal in den Vorrat gebucht (ohne schon über die Liste Gebuchtes).
  const refreshOrder = async (orderProviderId: string, orderId: string) => {
    setStatusError(null);
    try {
      const { order, pantry: delivered } = await api.orderStatus(orderProviderId, orderId);
      receiveOrder(order, delivered);
    } catch (e) {
      setStatusError(i18n.error(e));
    }
  };

  return (
    <Screen>
      {plan && plan.weeks.length > 1 ? (
        <ChipRow>
          {plan.weeks.map((w, i) => (
            <Chip
              key={i}
              label={`${t("plan.week", { n: i + 1 })} · ${formatDay(addDays(plan.startDate, w.startDay), i18n.language)}`}
              selected={week === w}
              onPress={() => {
                setSelectedWeek(i);
                setBookedNow(null);
              }}
            />
          ))}
        </ChipRow>
      ) : null}
      {!plan ? (
        <Card title={t("shopping.list")} icon="🛒">
          <Muted>{t(extras.length > 0 ? "shopping.extrasNoPlan" : "shopping.needPlan")}</Muted>
        </Card>
      ) : toBuy.length === 0 ? (
        <Card title={t("shopping.list")} icon="🎉">
          <Muted>{t("shopping.allThere")}</Muted>
        </Card>
      ) : (
        <HeroCard>
          <Text style={styles.heroMuted}>🛒 {t("shopping.weekTitle", { n: weekIndex + 1 })}</Text>
          <Text style={styles.heroHeading}>{t("plan.approx", { price: i18n.price(week!.totalPrice) })}</Text>
          <ProgressBar value={checkedCount} max={toBuy.length} light />
          <Text style={styles.heroText}>{t("shopping.inCart", { done: checkedCount, total: toBuy.length })}</Text>
          <Text style={styles.heroMuted}>
            {t("shopping.tapHint")} {t("common.estimatedPrices")}
          </Text>
        </HeroCard>
      )}
      {toBuy.length > 0 || extras.length > 0 ? (
        <>
          <ChipRow>
            <Chip label={t("shopping.orderOpen")} selected={orderOpen} onPress={() => setOrderOpen((open) => !open)} />
          </ChipRow>
          {orderOpen ? <ShopOrderCard order={order} onDone={() => setOrderOpen(false)} /> : null}
        </>
      ) : null}
      {groups.map(({ category, items }) => {
        const style = { emoji: CATEGORY_EMOJI[category], ...categories[category] };
        return (
          <Card key={category} title={t(`pantry.categories.${category}`)} icon={style.emoji} tint={style.tint}>
            {items.map((item) => {
              const checked = shoppingChecked.includes(checkKey(item.ingredientId));
              const inPantry = shoppingBooked.includes(checkKey(item.ingredientId));
              return (
                <Pressable
                  key={item.ingredientId}
                  accessibilityRole="checkbox"
                  // aria-* statt accessibilityState: Das versteht auch die Web-Version (react-native-web 0.21
                  // übergeht accessibilityState), Screenreader im Browser hören dann „angehakt“.
                  aria-checked={checked}
                  onPress={() => toggleShoppingItem(checkKey(item.ingredientId))}
                  style={[styles.row, { paddingVertical: 4, opacity: checked ? 0.5 : 1 }]}
                >
                  <IconBubble emoji={ingredientEmoji(ingredients.get(item.ingredientId))} tint={style.tint} size={40} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={[styles.text, { fontWeight: "600" }, checked && { textDecorationLine: "line-through" }]}>
                      {i18n.ingredientName(item.ingredientId)}
                    </Text>
                    <Muted>
                      {t("shopping.packs", { packs: item.packs, size: i18n.number(item.packSize), unit: i18n.unit(item.unit) })}
                      {inPantry ? ` · 🧺 ${t("shopping.inPantry")}` : ""}
                    </Muted>
                  </View>
                  <Text style={[styles.text, { color: style.color, fontWeight: "700" }]}>{i18n.price(item.price)}</Text>
                  <CheckMark checked={checked} />
                </Pressable>
              );
            })}
          </Card>
        );
      })}
      {extras.length > 0 ? <ExtrasCard lines={extras} /> : null}
      {/* Nach dem Buchen bleibt die Bestätigung stehen, auch wenn danach nichts mehr auf der Liste steht. */}
      {toBuy.length > 0 || extras.length > 0 || bookedNow ? (
        <Card>
          <Muted>{bookNote}</Muted>
          <Button label={t("shopping.bookChecked", { n: toBook })} onPress={bookChecked} disabled={toBook === 0} />
        </Card>
      ) : null}

      {carryOver.length > 0 ? (
        <Card>
          <Pressable
            accessibilityRole="button"
            aria-expanded={leftoversOpen}
            onPress={() => setLeftoversOpen((open) => !open)}
            style={styles.row}
          >
            <IconBubble emoji="⏳" tint={colors.accentTint} />
            <Text style={[styles.cardTitle, { flex: 1 }]}>{t("shopping.leftoversTitle", { n: carryOver.length })}</Text>
            <Text style={[styles.cardTitle, { color: colors.accent }]}>{leftoversOpen ? "▾" : "▸"}</Text>
          </Pressable>
          {leftoversOpen ? (
            <>
              <Muted>{t("shopping.leftoversHint")}</Muted>
              {carryOver.map(({ item, daysLeft }) => (
                <View key={item.ingredientId} style={[styles.row, { paddingVertical: 3 }]}>
                  <Text style={{ fontSize: 20 }}>{ingredientEmoji(ingredients.get(item.ingredientId))}</Text>
                  <Text style={[styles.text, { flex: 1 }]}>
                    {i18n.ingredientName(item.ingredientId)}{" "}
                    <Text style={styles.muted}>{i18n.amount(item.leftover, item.unit)}</Text>
                  </Text>
                  {daysLeft <= 7 ? (
                    <Badge label={t("shopping.useSoon", { days: daysLeft })} color={colors.warning} tint={colors.accentTint} />
                  ) : (
                    <Muted>{t("shopping.keepsDays", { days: daysLeft })}</Muted>
                  )}
                </View>
              ))}
            </>
          ) : null}
        </Card>
      ) : null}

      {toBuy.length > 0 && providers.length > 0 ? (
        <Card title={t("shopping.deliver")} icon="🚚" tint={colors.accentTint}>
          <ChipRow>
            {providers.map((p) => (
              <Chip key={p.id} label={providerName(p)} selected={providerId === p.id} onPress={() => setProviderId(p.id)} />
            ))}
          </ChipRow>
          {providers
            .filter((p) => p.id === providerId)
            .map((p) => (
              <Muted key={p.id}>{providerDescription(p)}</Muted>
            ))}
          <Button label={t("shopping.order")} onPress={placeOrder} loading={loading} disabled={!providerId} />
          <ErrorText message={orderError} />
        </Card>
      ) : null}

      {orders.length > 0 ? (
        <Card title={t("shopping.orders")} icon="📦">
          {orders.map((order) => (
            <View key={order.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.text}>
                  {t("shopping.articles", { date: new Date(order.createdAt).toLocaleDateString(i18n.language), n: order.lines.length })}
                </Text>
                <Muted>{t(`shopping.status.${order.status}`)}</Muted>
              </View>
              {canCheckOrder(order, providers) ? (
                <Button label={t("shopping.checkStatus")} variant="secondary" onPress={() => refreshOrder(order.providerId, order.id)} />
              ) : null}
            </View>
          ))}
          <ErrorText message={statusError} />
        </Card>
      ) : null}

      <Button label={`🧺 ${t("shopping.pantry")} ›`} variant="secondary" onPress={() => router.push("/pantry")} />
    </Screen>
  );
}

/**
 * „🏪 Reihenfolge im Laden“ (Backlog V5.4, lib/shopOrder.ts): alle Bereiche mit Pfeilen nach oben und unten – die Liste
 * darunter folgt gleich. Die erste Änderung legt den Laden an; „Standardreihenfolge“ fragt vorher nach.
 */
function ShopOrderCard({ order, onDone }: { order: Category[]; onDone: () => void }) {
  const { categories, styles } = useAppTheme();
  const { changeShopOrder } = useStore();
  const { t } = useI18n();
  const reset = async () => {
    const ok = await confirmAction({
      title: t("shopping.orderResetConfirm"),
      message: t("shopping.orderResetMessage"),
      confirm: t("shopping.orderResetButton"),
      cancel: t("common.cancel"),
    });
    if (ok) changeShopOrder(() => [...CATEGORY_ORDER]);
  };
  return (
    <Card title={t("shopping.orderTitle")} icon="🏪">
      <Muted>{t("shopping.orderHint")}</Muted>
      {order.map((category, index) => {
        const name = t(`pantry.categories.${category}`);
        return (
          <View key={category} style={[styles.row, { paddingVertical: 2 }]}>
            <IconBubble emoji={CATEGORY_EMOJI[category]} tint={categories[category].tint} size={36} />
            <Text style={[styles.text, { flex: 1 }]}>{name}</Text>
            <OrderArrow
              label="↑"
              accessibilityLabel={t("shopping.orderUp", { name })}
              disabled={index === 0}
              onPress={() => changeShopOrder((current) => moveCategory(current, category, -1))}
            />
            <OrderArrow
              label="↓"
              accessibilityLabel={t("shopping.orderDown", { name })}
              disabled={index === order.length - 1}
              onPress={() => changeShopOrder((current) => moveCategory(current, category, 1))}
            />
          </View>
        );
      })}
      <Button label={t("shopping.orderReset")} variant="secondary" disabled={isDefaultOrder(order)} onPress={reset} />
      <Button label={`✓ ${t("common.done")}`} onPress={onDone} />
    </Card>
  );
}

/** Pfeil nach oben bzw. unten in „Reihenfolge im Laden“ – groß genug zum Tippen (44 × 44). */
function OrderArrow({ label, accessibilityLabel, disabled, onPress }: { label: string; accessibilityLabel: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.selected },
        disabled ? { opacity: 0.35 } : pressed ? { opacity: 0.6 } : null,
      ]}
    >
      <Text style={{ fontSize: 20, fontWeight: "800", color: colors.primary }}>{label}</Text>
    </Pressable>
  );
}

/** Der Haken rechts in einer Zeile der Einkaufsliste. */
function CheckMark({ checked }: { checked: boolean }) {
  const { colors } = useAppTheme();
  return (
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: 13,
        borderWidth: 2,
        borderColor: checked ? colors.primary : colors.border,
        backgroundColor: checked ? colors.primary : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {checked ? <Text style={{ color: colors.primaryText, fontWeight: "800" }}>✓</Text> : null}
    </View>
  );
}

/**
 * Zeilen „Zusätzlich“ (Backlog V5.2 Teil 4, lib/shoppingExtras.ts): Fehlendes aus „Was kann ich kochen?“, neben dem
 * Wocheneinkauf des Plans – ganze Packungen mit Richtpreis und für welche Rezepte. Abhaken wie die übrigen Zeilen, „✕“
 * nimmt eine Zeile von der Liste. Haken und „✕“ sind getrennte Knöpfe (im Browser keine verschachtelten Schaltflächen).
 */
function ExtrasCard({ lines }: { lines: ExtraLine[] }) {
  const { categories, styles } = useAppTheme();
  const { ingredients, recipes, toggleShoppingExtra, removeShoppingExtra } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const total = lines.reduce((sum, line) => sum + line.price, 0);
  // Höchstens zwei Rezepte mit Namen, dann „und 2 weitere“; gelöschte Rezepte fehlen.
  const forRecipes = (ids: string[]) => {
    const names = ids.flatMap((id) => {
      const recipe = recipes.get(id);
      return recipe ? [i18n.recipe(recipe).name] : [];
    });
    if (names.length === 0) return "";
    if (names.length <= 2) return t("shopping.extraFor", { names: names.join(", ") });
    return t("shopping.extraForMore", { names: names.slice(0, 2).join(", "), n: names.length - 2 });
  };
  return (
    <Card title={t("shopping.extrasTitle")} icon="➕">
      <Muted>{t("shopping.extrasHint", { price: i18n.price(total) })}</Muted>
      {lines.map((line) => {
        // extraLines liefert nur Zeilen mit bekannter Zutat.
        const ingredient = ingredients.get(line.ingredientId)!;
        const style = categories[ingredient.category];
        const name = i18n.ingredientName(line.ingredientId);
        const recipesText = forRecipes(line.recipeIds);
        return (
          <View key={line.ingredientId} style={[styles.row, { paddingVertical: 4 }]}>
            <Pressable
              accessibilityRole="checkbox"
              aria-checked={line.checked}
              onPress={() => toggleShoppingExtra(line.ingredientId)}
              style={[styles.row, { flex: 1, opacity: line.checked ? 0.5 : 1 }]}
            >
              <IconBubble emoji={ingredientEmoji(ingredient)} tint={style.tint} size={40} />
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={[styles.text, { fontWeight: "600" }, line.checked && { textDecorationLine: "line-through" }]}>{name}</Text>
                <Muted>
                  {t("shopping.packs", { packs: line.packs, size: i18n.number(line.packSize), unit: i18n.unit(ingredient.unit) })}
                  {recipesText ? ` · ${recipesText}` : ""}
                </Muted>
              </View>
              <Text style={[styles.text, { color: style.color, fontWeight: "700" }]}>{i18n.price(line.price)}</Text>
              <CheckMark checked={line.checked} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("shopping.extraRemove", { name })}
              onPress={() => removeShoppingExtra(line.ingredientId)}
              hitSlop={8}
              style={{ paddingHorizontal: 4, paddingVertical: 6 }}
            >
              <Text style={[styles.muted, { fontSize: 18 }]}>✕</Text>
            </Pressable>
          </View>
        );
      })}
    </Card>
  );
}
