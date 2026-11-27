import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type MealKey = "breakfast" | "lunch" | "snacks" | "dinner";
export type ScheduleKind = "normal" | "holiday";
export type TimeSlot = {
  key: MealKey;
  label: string;
  start: string;
  end: string;
};
export type Notice = { id: string; message: string; createdAt?: string };
export type CloudHostel = {
  id: string;
  name: string;
  menuImageUrl: string | null;
  menuImageName: string;
  menuByDay: Record<string, Record<MealKey, string>>;
  timings: Record<ScheduleKind, TimeSlot[]>;
  notices: Notice[];
};

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MEALS: { key: MealKey; label: string }[] = [
  { key: "breakfast", label: "Breakfast" },
  { key: "lunch", label: "Lunch" },
  { key: "snacks", label: "Evening snacks" },
  { key: "dinner", label: "Dinner" },
];

function requireSupabase() {
  if (!supabase) throw new Error("Cloud backend is not configured. Add the Supabase URL and publishable key.");
  return supabase;
}

export function currentWeekStart(): string {
  const date = new Date();
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function defaultTimings(): Record<ScheduleKind, TimeSlot[]> {
  const normal: TimeSlot[] = [
    { key: "breakfast", label: "Breakfast", start: "07:30", end: "09:00" },
    { key: "lunch", label: "Lunch", start: "12:30", end: "14:00" },
    { key: "snacks", label: "Evening snacks", start: "16:30", end: "17:30" },
    { key: "dinner", label: "Dinner", start: "19:30", end: "21:00" },
  ];
  const holiday: TimeSlot[] = [
    { key: "breakfast", label: "Breakfast", start: "08:00", end: "09:30" },
    { key: "lunch", label: "Lunch", start: "13:00", end: "14:30" },
    { key: "snacks", label: "Evening snacks", start: "17:00", end: "18:00" },
    { key: "dinner", label: "Dinner", start: "20:00", end: "21:30" },
  ];
  return { normal, holiday };
}

export async function loadCloudHostels(): Promise<CloudHostel[]> {
  const client = requireSupabase();
  const weekStart = currentWeekStart();
  const [
    hostelsResult,
    menusResult,
    itemsResult,
    timingsResult,
    noticesResult,
  ] = await Promise.all([
    client.from("hostels").select("id,name").eq("is_active", true).order("name"),
    client.from("weekly_menus").select("hostel_id,image_path,image_name").eq("week_start", weekStart),
    client.from("menu_items").select("hostel_id,day_of_week,meal_type,items").eq("week_start", weekStart),
    client.from("mess_timings").select("hostel_id,schedule_type,meal_type,start_time,end_time"),
    client.from("notices").select("id,hostel_id,message,created_at").eq("active", true).order("created_at", { ascending: false }),
  ]);

  for (const result of [hostelsResult, menusResult, itemsResult, timingsResult, noticesResult]) {
    if (result.error) throw result.error;
  }

  const imageByHostel = new Map<string, { path: string; name: string }>();
  for (const menu of menusResult.data ?? []) {
    if (menu.image_path) imageByHostel.set(menu.hostel_id, { path: menu.image_path, name: menu.image_name ?? "Weekly menu" });
  }

  const mealByDay = new Map<string, Record<MealKey, string>>();
  for (const item of itemsResult.data ?? []) {
    const dayName = DAYS[(Number(item.day_of_week) || 1) - 1];
    if (!dayName || !["breakfast", "lunch", "snacks", "dinner"].includes(item.meal_type)) continue;
    const key = `${item.hostel_id}:${dayName}`;
    const day = mealByDay.get(key) ?? { breakfast: "", lunch: "", snacks: "", dinner: "" };
    day[item.meal_type as MealKey] = item.items ?? "";
    mealByDay.set(key, day);
  }

  const timingsByHostel = new Map<string, Record<ScheduleKind, TimeSlot[]>>();
  for (const row of timingsResult.data ?? []) {
    const schedule = row.schedule_type as ScheduleKind;
    if (schedule !== "normal" && schedule !== "holiday") continue;
    if (!["breakfast", "lunch", "snacks", "dinner"].includes(row.meal_type)) continue;
    const target = timingsByHostel.get(row.hostel_id) ?? { normal: [], holiday: [] };
    const meal = MEALS.find((entry) => entry.key === row.meal_type);
    target[schedule].push({
      key: row.meal_type as MealKey,
      label: meal?.label ?? row.meal_type,
      start: String(row.start_time ?? "00:00").slice(0, 5),
      end: String(row.end_time ?? "00:00").slice(0, 5),
    });
    timingsByHostel.set(row.hostel_id, target);
  }

  const noticesByHostel = new Map<string, Notice[]>();
  for (const row of noticesResult.data ?? []) {
    const current = noticesByHostel.get(row.hostel_id) ?? [];
    current.push({ id: row.id, message: row.message, createdAt: row.created_at });
    noticesByHostel.set(row.hostel_id, current);
  }

  return (hostelsResult.data ?? []).map((hostel) => {
    const image = imageByHostel.get(hostel.id);
    const timing = timingsByHostel.get(hostel.id) ?? defaultTimings();
    return {
      id: hostel.id,
      name: hostel.name,
      menuImageUrl: image ? client.storage.from("mess-menus").getPublicUrl(image.path).data.publicUrl : null,
      menuImageName: image?.name ?? "",
      menuByDay: Object.fromEntries(DAYS.map((day) => [
        day,
        mealByDay.get(`${hostel.id}:${day}`) ?? { breakfast: "", lunch: "", snacks: "", dinner: "" },
      ])),
      timings: {
        normal: timing.normal.length ? timing.normal : defaultTimings().normal,
        holiday: timing.holiday.length ? timing.holiday : defaultTimings().holiday,
      },
      notices: noticesByHostel.get(hostel.id) ?? [],
    };
  });
}

export async function isMessAdmin(userId: string): Promise<boolean> {
  const client = requireSupabase();
  const { data, error } = await client.from("mess_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function signInAdmin(email: string, password: string) {
  const client = requireSupabase();
  return client.auth.signInWithPassword({ email, password });
}

export async function signOutAdmin() {
  const client = requireSupabase();
  return client.auth.signOut();
}

async function currentUser(): Promise<User> {
  const client = requireSupabase();
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error("Please sign in with an authorized mess admin account.");
  return data.user;
}

export async function saveMenuItem(hostelId: string, dayName: string, meal: MealKey, items: string) {
  const client = requireSupabase();
  const user = await currentUser();
  const dayOfWeek = DAYS.indexOf(dayName) + 1;
  if (dayOfWeek < 1) throw new Error("Invalid menu day.");
  const { error } = await client.from("menu_items").upsert({
    hostel_id: hostelId,
    week_start: currentWeekStart(),
    day_of_week: dayOfWeek,
    meal_type: meal,
    items,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: "hostel_id,week_start,day_of_week,meal_type" });
  if (error) throw error;
}

export async function saveTiming(hostelId: string, schedule: ScheduleKind, meal: MealKey, start: string, end: string) {
  const client = requireSupabase();
  const user = await currentUser();
  const { error } = await client.from("mess_timings").upsert({
    hostel_id: hostelId,
    schedule_type: schedule,
    meal_type: meal,
    start_time: start,
    end_time: end,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: "hostel_id,schedule_type,meal_type" });
  if (error) throw error;
}

export async function uploadWeeklyMenu(hostelId: string, file: File) {
  const client = requireSupabase();
  const user = await currentUser();
  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${hostelId}/${currentWeekStart()}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await client.storage.from("mess-menus").upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) throw uploadError;

  const { error: rowError } = await client.from("weekly_menus").upsert({
    hostel_id: hostelId,
    week_start: currentWeekStart(),
    image_path: path,
    image_name: file.name,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: "hostel_id,week_start" });
  if (rowError) throw rowError;

  return client.storage.from("mess-menus").getPublicUrl(path).data.publicUrl;
}

export async function addCloudNotice(hostelId: string, message: string): Promise<Notice> {
  const client = requireSupabase();
  const user = await currentUser();
  const { data, error } = await client.from("notices").insert({
    hostel_id: hostelId,
    message,
    created_by: user.id,
  }).select("id,message,created_at").single();
  if (error) throw error;
  return { id: data.id, message: data.message, createdAt: data.created_at };
}

export async function removeCloudNotice(noticeId: string) {
  const client = requireSupabase();
  const { error } = await client.from("notices").delete().eq("id", noticeId);
  if (error) throw error;
}

export async function addCloudHostel(name: string): Promise<{ id: string; name: string }> {
  const client = requireSupabase();
  const user = await currentUser();
  const slugBase = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 35) || "hostel";
  const slug = `${slugBase}-${crypto.randomUUID().slice(0, 8)}`;
  const { data, error } = await client.from("hostels").insert({
    name: name.trim(),
    slug,
    created_by: user.id,
  }).select("id,name").single();
  if (error) throw error;

  const defaultSlots: Array<{ schedule_type: ScheduleKind; meal_type: MealKey; start_time: string; end_time: string }> = [
    { schedule_type: "normal", meal_type: "breakfast", start_time: "07:30", end_time: "09:00" },
    { schedule_type: "normal", meal_type: "lunch", start_time: "12:30", end_time: "14:00" },
    { schedule_type: "normal", meal_type: "snacks", start_time: "16:30", end_time: "17:30" },
    { schedule_type: "normal", meal_type: "dinner", start_time: "19:30", end_time: "21:00" },
    { schedule_type: "holiday", meal_type: "breakfast", start_time: "08:00", end_time: "09:30" },
    { schedule_type: "holiday", meal_type: "lunch", start_time: "13:00", end_time: "14:30" },
    { schedule_type: "holiday", meal_type: "snacks", start_time: "17:00", end_time: "18:00" },
    { schedule_type: "holiday", meal_type: "dinner", start_time: "20:00", end_time: "21:30" },
  ];
  const { error: timingsError } = await client.from("mess_timings").insert(
    defaultSlots.map((slot) => ({ ...slot, hostel_id: data.id, updated_by: user.id }))
  );
  if (timingsError) {
    await client.from("hostels").delete().eq("id", data.id);
    throw timingsError;
  }
  return data;
}
