import { AppConfig, BellSchedule, Holiday, SpecialEvent } from '../types';

function formatSchedule(schedule: BellSchedule[]) {
  return schedule.map(s => {
    const [hours, minutes] = s.time.split(':').map(Number);
    const dayMask = s.days.reduce((acc, d) => acc | (1 << d), 0);
    return `  {${hours}, ${minutes}, ${s.type === 'long' ? 0 : s.repeats || 1}, ${s.type === 'long' ? 1 : 0}, ${dayMask}}`;
  }).join(',\n');
}

function formatHolidays(holidays: Holiday[]) {
  return holidays.map(h => `  {${h.month}, ${h.day}}`).join(',\n');
}

function formatSpecialEvents(events: SpecialEvent[]) {
  if (events.length === 0) return '';
  return events.map(e => {
    const timings = formatSchedule(e.schedule);
    return `const BellTime special_${e.id}_timings[] = {\n${timings}\n};`;
  }).join('\n\n');
}

export function generateArduinoCode(config: AppConfig): string {
  const summerStr = formatSchedule(config.summerSchedule);
  const winterStr = formatSchedule(config.winterSchedule);
  const sc = config.seasonalConfig;
  const holidaysStr = formatHolidays(config.holidays);
  const specialEventsTimingsStr = formatSpecialEvents(config.specialEvents);

  const specialEventsMetaStr = config.specialEvents.map(e => {
    return `  {${e.month}, ${e.day}, special_${e.id}_timings, ${e.schedule.length}}`;
  }).join(',\n');

  return `/*
 * Ryan International School - Smart Bell System
 * Enterprise Automation Firmware v2.0
 * 
 * Hardware Connections:
 * RTC (DS3231): SDA -> A4, SCL -> A5, VCC -> 5V, GND -> GND
 * Relay Module: IN -> pin 7, VCC -> 5V, GND -> GND
 * Manual Switch: Parallel to Relay COM/NO
 */

#include <Wire.h>
#include <RTClib.h>
#include <EEPROM.h>
#include <avr/wdt.h>

RTC_DS3231 rtc;

const int RELAY_PIN = 7;

struct BellTime {
  int hour;
  int minute;
  int count;
  bool isLong;
  byte dayMask;
};

struct Holiday {
  int month;
  int day;
};

struct SpecialEvent {
  int month;
  int day;
  const BellTime* schedule;
  int size;
};

const BellTime summerSchedule[] = {
${summerStr}
};

const BellTime winterSchedule[] = {
${winterStr}
};

const Holiday holidays[] = {
${holidaysStr}
};

${specialEventsTimingsStr}

const SpecialEvent specialEvents[] = {
${specialEventsMetaStr}
};

const int summerSize = ${config.summerSchedule.length};
const int winterSize = ${config.winterSchedule.length};
const int holidayCount = ${config.holidays.length};
const int specialEventCount = ${config.specialEvents.length};

// Global State
bool bellRungToday[20] = {false};
int lastDay = -1;
bool holidayMode = false;

// Async Bell Control
bool currentlyRinging = false;
unsigned long ringStartTime = 0;
int ringsRemaining = 0;
bool isLongCurrent = false;
bool gapActive = false;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, HIGH); 
  
  Serial.begin(9600);
  for(int i=0; i<10; i++) { delay(100); digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN)); }
  
  Serial.println();
  Serial.println(F("--- [ SMART BELL SYSTEM READY ] ---"));
  
  if (!rtc.begin()) {
    Serial.println(F("Error: RTC module not detected."));
  }

  if (rtc.lostPower()) {
    Serial.println(F("RTC: Updating time..."));
    rtc.adjust(DateTime(__DATE__, __TIME__));
  }

  lastDay = EEPROM.read(50);
  for (int i = 0; i < 20; i++) bellRungToday[i] = EEPROM.read(i);

  DateTime now_boot = rtc.now();
  Serial.print(F("Current RTC Time: ")); 
  Serial.print(now_boot.hour()); 
  Serial.print(":"); 
  Serial.println(now_boot.minute());
}

void startRing(int count, bool isLong) {
  if (currentlyRinging || holidayMode) return;
  int actualCount = isLong ? 1 : (count > 0 ? count : 1);
  
  currentlyRinging = true;
  ringsRemaining = actualCount;
  isLongCurrent = isLong;
  gapActive = false;
  ringStartTime = millis();
  digitalWrite(RELAY_PIN, LOW);
  Serial.print(F("Ringing Start: ")); 
  Serial.println(actualCount);
}

void processAsyncRinging() {
  if (!currentlyRinging) return;
  unsigned long now = millis();
  unsigned long elapsed = now - ringStartTime;
  int duration = isLongCurrent ? 5000 : 800;

  if (!gapActive) {
    if (elapsed >= (unsigned long)duration) {
      digitalWrite(RELAY_PIN, HIGH); // OFF
      ringsRemaining--;
      if (ringsRemaining > 0) {
        gapActive = true;
        ringStartTime = now;
      } else {
        currentlyRinging = false;
        gapActive = false;
      }
    }
  } else {
    if (elapsed >= 600) { // Gap duration
      gapActive = false;
      ringStartTime = now;
      digitalWrite(RELAY_PIN, LOW); // ON next ring
    }
  }
}

void loop() {
  processAsyncRinging();

  // Heartbeat LED (Slow blink)
  digitalWrite(LED_BUILTIN, (millis() / 1000) % 2);

  // Serial command check
  if (Serial.available()) {
    String cmd = Serial.readStringUntil((char)10);
    cmd.trim();
    if (cmd == "ring") { 
      Serial.println(F(">>> Manual Ring Triggered"));
      startRing(1, true); 
    }
    else if (cmd == "reset") { 
      for(int i=0; i<20; i++) { bellRungToday[i] = false; EEPROM.update(i,0); }
      Serial.println(F(">>> Logs Cleared")); 
    }
    else if (cmd == "status") {
      DateTime now_stat = rtc.now();
      Serial.print(F(">>> RTC Clock: ")); 
      Serial.print(now_stat.hour()); 
      Serial.print(":"); 
      Serial.println(now_stat.minute());
      Serial.print(F(">>> Holiday mode: ")); 
      Serial.println(holidayMode ? "YES" : "NO");
    }
  }

  static unsigned long lastCheck = 0;
  if (millis() - lastCheck < 1000) return;
  lastCheck = millis();

  DateTime now = rtc.now();
  if (now.year() < 2000) return;

  if (now.day() != lastDay) {
    for (int i = 0; i < 20; i++) { bellRungToday[i] = false; EEPROM.update(i, 0); }
    lastDay = now.day();
    EEPROM.write(50, lastDay);
    Serial.println(F("Day Changed."));
  }

  // Holiday Check
  bool isHolCurrent = false;
  for(int i=0; i<holidayCount; i++) {
    if (now.month() == holidays[i].month && now.day() == holidays[i].day) {
      isHolCurrent = true;
      break;
    }
  }
  holidayMode = isHolCurrent;
  if (holidayMode) return;

  const BellTime* currentSchedule = NULL;
  int currentSize = 0;

  // Check Special Events
  for(int i=0; i<specialEventCount; i++) {
    if (now.month() == specialEvents[i].month && now.day() == specialEvents[i].day) {
      currentSchedule = specialEvents[i].schedule;
      currentSize = specialEvents[i].size;
      break;
    }
  }

  // Fallback to Seasonal
  if (currentSchedule == NULL) {
    int cur = now.month() * 100 + now.day();
    int s = ${sc.summerStart.month} * 100 + ${sc.summerStart.day};
    int w = ${sc.winterStart.month} * 100 + ${sc.winterStart.day};
    bool isSummer = (s < w) ? (cur >= s && cur < w) : (cur >= s || cur < w);
    currentSchedule = isSummer ? summerSchedule : winterSchedule;
    currentSize = isSummer ? summerSize : winterSize;
  }

  for (int i = 0; i < currentSize; i++) {
    if (now.hour() == currentSchedule[i].hour && now.minute() == currentSchedule[i].minute) {
      if ((currentSchedule[i].dayMask & (1 << now.dayOfTheWeek())) && !bellRungToday[i]) {
        startRing(currentSchedule[i].count, currentSchedule[i].isLong);
        bellRungToday[i] = true;
        EEPROM.update(i, 1);
      }
    }
  }
}
`;
}
