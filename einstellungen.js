// Web-Version: Einstellungen (Sprache, Erscheinung, Farben, Bewegung, Schrift, Startseite).
// Sie gelten für dieses Gerät und liegen im Speicher des Browsers; mit den Rechnungsdaten haben sie nichts zu tun.
// Arabisch übersetzt nur die Oberfläche. Rechnungen, PDFs und alles, was ans Finanzamt geht, bleiben deutsch.
window.Einstellungen = (() => {
  const VORGABE = { sprache: 'de', modus: 'auto', farbe: 'orient', bewegung: 'lebhaft', schrift: 'normal', start: 'tab-start' };
  let e = { ...VORGABE };
  try { e = { ...VORGABE, ...JSON.parse(localStorage.getItem('einstellungen') || '{}') }; } catch { /* Speicher nicht verfügbar: Vorgaben gelten */ }
  // Einmalig: Die neue Farbwelt „Orient“ (wie die Rechnung) wird zur Auswahl; wer danach eine andere wählt, behält sie.
  if (!e.orient) { e.farbe = 'orient'; e.orient = 1; try { localStorage.setItem('einstellungen', JSON.stringify(e)); } catch { /* gilt dann nur bis zum Schließen */ } }
  const html = document.documentElement;
  function anwenden() {
    html.dataset.modus = e.modus; html.dataset.farbe = e.farbe; html.dataset.bewegung = e.bewegung; html.dataset.schrift = e.schrift;
    html.lang = e.sprache; html.dir = e.sprache === 'ar' ? 'rtl' : 'ltr';
  }
  function setzen(name, wert) {
    e[name] = wert;
    try { localStorage.setItem('einstellungen', JSON.stringify(e)); } catch { /* gilt dann nur bis zum Schließen */ }
    anwenden();
  }
  anwenden();

  // ---------- Arabisch ----------
  const WB = {
    'Buchhaltung': 'المحاسبة', 'Übersicht': 'نظرة عامة', 'Rechnungen': 'الفواتير', 'Kostenvoranschläge': 'عروض الأسعار', 'Nummern': 'الأرقام', 'Auftraggeber': 'العميل', 'Ausgaben': 'المصاريف',
    'Fahrtenbuch': 'دفتر الرحلات', 'EÜR & Abgabe': 'EÜR والتسليم', 'Einstellungen': 'الإعدادات', 'Mehr': 'المزيد', 'Neu anlegen': 'إضافة جديد', 'Projekt': 'المشروع', 'Alle Projekte': 'كل المشاريع',
    'Neu laden': 'تحديث', 'Abmelden': 'تسجيل الخروج', 'Mac-Programm': 'البرنامج الأصلي عالماك', 'im Mac-Programm auslesen →': 'اقرأه بالبرنامج الأصلي →', 'Rechnungsnummern': 'أرقام الفواتير', 'Mit Microsoft anmelden': 'الدخول بحساب Microsoft', 'Neu anmelden': 'دخول من جديد', 'Erneut versuchen': 'حاول مرة ثانية',
    'Rechnungen, Ausgaben und Fahrten – auf dem Mac und dem iPhone.': 'الفواتير والمصاريف والرحلات – على الماك والآيفون.',
    'Die Daten liegen in deinem OneDrive. Auf diesem Gerät wird nichts davon gespeichert.': 'البيانات محفوظة في OneDrive عندك. لا يُحفظ شيء منها على هذا الجهاز.',
    'Zahlungsstatus und Nummern lassen sich hier ändern – alles andere vorerst am Mac.': 'هنا يمكن تعديل حالة الدفع والأرقام – الباقي حالياً على الماك.', 'Stand': 'آخر تحديث',
    'Lade aus OneDrive …': 'جارٍ التحميل من OneDrive …', 'Wird geladen …': 'جارٍ التحميل …', 'Das hat nicht geklappt': 'لم تنجح العملية', 'Keine Verbindung zum OneDrive.': 'لا يوجد اتصال مع OneDrive.',
    'Das geht in der Web-Version noch nicht. Bitte vorerst am Mac erledigen.': 'هذا غير متاح بعد في نسخة الويب. نفّذه حالياً على الماك.', 'Das geht im Moment nur am Mac.': 'هذا متاح حالياً على الماك فقط.',
    'Diese Funktion kommt in einer späteren Stufe der Web-Version.': 'هذه الميزة تأتي في مرحلة لاحقة من نسخة الويب.', 'Gespeichert': 'تم الحفظ',
    'Im OneDrive fehlt stammdaten.json: Absender und Auftraggeber sind hier leer, bis am Mac einmal ein Auftraggeber gespeichert wurde.': 'ملف stammdaten.json غير موجود في OneDrive: بيانات المرسل والعملاء فارغة هنا إلى أن يُحفظ عميل مرة واحدة على الماك.',
    // Knöpfe
    'Neue Rechnung': 'فاتورة جديدة', 'Beleg erfassen': 'تسجيل إيصال', 'Fahrt eintragen': 'تسجيل رحلة', 'Neuer Kostenvoranschlag': 'عرض سعر جديد', 'Vorschau': 'معاينة', 'Bearbeiten': 'تعديل', 'Ändern': 'تعديل',
    'Löschen': 'حذف', 'Kopieren': 'نسخ', 'PDF erzeugen': 'إنشاء PDF', 'Stornieren': 'إلغاء (Storno)', 'Mailtext': 'نص البريد', 'Korrigieren': 'تصحيح', 'versendet': 'أُرسلت', 'bezahlt': 'مدفوعة', 'Speichern': 'حفظ',
    'Abbrechen': 'إلغاء', 'Schließen': 'إغلاق', 'Herunterladen': 'تنزيل', 'Erfassen': 'تسجيل', 'Berechnen': 'احسب', 'Ausgabe speichern': 'حفظ المصروف', 'Neue Kategorie': 'فئة جديدة', 'Fahrt speichern': 'حفظ الرحلة',
    'Projekt anlegen': 'إنشاء مشروع', 'Rechnung nachtragen': 'إضافة فاتورة لاحقاً', 'Lücke begründen': 'تبرير الفجوة', 'In Rechnung umwandeln': 'تحويل إلى فاتورة', 'Korrektur speichern': 'حفظ التصحيح',
    'Entwurf speichern': 'حفظ المسودة', 'Als Vorlage speichern': 'حفظ كقالب', 'Zurück ohne Speichern': 'رجوع بلا حفظ', 'Speichern und ansehen': 'حفظ ومعاينة', 'Abschließen (Nummer + PDF)': 'إنهاء (رقم + PDF)',
    'Abschließen': 'إنهاء', 'Speichern + PDF': 'حفظ + PDF', 'Zeile': 'سطر', 'Fahrzeit und km': 'وقت الطريق والكيلومترات', '+ Zeile': '+ سطر', '+ Fahrzeit und km': '+ وقت الطريق والكيلومترات',
    'Paket (ZIP) herunterladen': 'تنزيل الحزمة (ZIP)', 'Mein ELSTER öffnen': 'فتح Mein ELSTER', 'ansehen': 'عرض', 'Weitere Aktionen': 'إجراءات أخرى', 'Zeile entfernen': 'حذف السطر', 'Fahrzeug speichern': 'حفظ السيارة',
    'Abrechnung als PDF': 'كشف الحساب PDF', 'Alle Fahrten als PDF': 'كل الرحلات PDF', 'Alle Fahrten als CSV': 'كل الرحلات CSV', 'Nur betriebliche als PDF': 'رحلات العمل فقط PDF', 'In Mail-Programm öffnen': 'فتح في برنامج البريد',
    'Route in Google Maps öffnen': 'فتح المسار في Google Maps', 'PDFs einlesen': 'قراءة ملفات PDF', 'Geprüfte Liste übernehmen': 'اعتماد القائمة المدقَّقة',
    // Felder und Spalten
    'Nr.': 'الرقم', 'Nummer': 'الرقم', 'Datum': 'التاريخ', 'Betrag': 'المبلغ', 'Betrag €': 'المبلغ €', 'Status': 'الحالة', 'Notiz': 'ملاحظة', 'Notiz / Dateien': 'ملاحظة / ملفات', 'Datei': 'ملف', 'Datei / Notiz': 'ملف / ملاحظة',
    'Händler': 'البائع', 'Kategorie': 'الفئة', 'Beleg': 'الإيصال', 'Beleg (Foto/PDF)': 'الإيصال (صورة/PDF)', 'Zahlungsart': 'طريقة الدفع', 'Auftraggeber (optional)': 'العميل (اختياري)', 'Karte': 'بطاقة', 'Bar': 'نقداً',
    'Überweisung': 'حوالة', 'Lastschrift': 'خصم مباشر', '— wählen —': '— اختر —', 'Rechnungsdatum': 'تاريخ الفاتورة', 'Leistung von': 'الخدمة من', 'bis (leer = ein Tag)': 'إلى (فارغ = يوم واحد)',
    'Gültig bis (optional)': 'صالح حتى (اختياري)', 'Leistungen': 'الخدمات', 'Leistung': 'الخدمة', 'Satz €': 'السعر €', 'Anzahl': 'العدد', 'Einheit': 'الوحدة', 'JC-Kd.-Nr.': 'رقم JC', 'Summe': 'المجموع',
    'Vorlage': 'القالب', 'Farben': 'الألوان', 'Anrede (optional)': 'التحية (اختياري)', 'Einleitung (optional)': 'المقدمة (اختياري)', 'Vorlage, Farben und Anrede': 'القالب والألوان والتحية', '(optional)': '(اختياري)',
    'Weitere Angaben neben der Nummer (optional, eine je Zeile)': 'معلومات إضافية بجانب الرقم (اختياري، واحدة في كل سطر)', 'wie beim Auftraggeber': 'كما عند العميل', 'Kurstabelle': 'جدول الدورات',
    'Freier Auftrag': 'مهمة حرة', 'Regelmäßiger Auftrag': 'مهمة دورية', 'Dunkelgrün und Gold': 'أخضر غامق وذهبي', 'Dunkelblau und Türkis': 'كحلي وفيروزي', 'Name': 'الاسم', 'Kurzname': 'الاسم المختصر',
    'Anschrift': 'العنوان', 'Ansprechperson': 'جهة الاتصال', 'E-Mail': 'البريد الإلكتروني', 'Kundennummer': 'رقم العميل', 'Standardsatz': 'السعر الافتراضي', 'km-Pauschale': 'بدل الكيلومتر', 'Ablageordner': 'مجلد الحفظ',
    'Vorlage der Rechnung': 'قالب الفاتورة', 'Farben der Rechnung': 'ألوان الفاتورة', 'Absender-E-Mail': 'بريد المرسل', '+ Neuer Auftraggeber': '+ عميل جديد', 'Neues Projekt': 'مشروع جديد', 'Name des Projekts': 'اسم المشروع',
    'Art': 'النوع', 'freiberuflich': 'عمل حر', 'angestellt': 'موظف', 'ehrenamtlich': 'تطوعي', 'Grund der Korrektur': 'سبب التصحيح', 'Neue PDF (optional)': 'PDF جديد (اختياري)', 'Jahr': 'السنة',
    'Telefon/Internet beruflich (%)': 'الهاتف/الإنترنت للعمل (%)', 'Homeoffice-Tage': 'أيام العمل من البيت', 'Zeile ': 'السطر ', 'Bezeichnung': 'البيان', 'Monat': 'الشهر', 'Einnahmen': 'الإيرادات', 'Überschuss': 'الفائض',
    'Ziel': 'الوجهة', 'Zweck': 'الغرض', 'Besucht': 'الجهة المزارة', 'Kilometerstand danach': 'عدّاد الكيلومترات بعد الرحلة', 'Kilometerstand davor': 'عدّاد الكيلومترات قبل الرحلة', 'Fahrt': 'الرحلة', 'km': 'كم',
    'Kilometer (einfache Strecke)': 'الكيلومترات (ذهاب فقط)', 'Hin und zurück': 'ذهاب وعودة', 'hin und zurück': 'ذهاب وعودة', 'Kilometer in Google Maps nachsehen': 'شوف الكيلومترات على Google Maps',
    'Route als Bild (optional)': 'صورة المسار (اختياري)', 'Einladung / Flyer (optional)': 'الدعوة / الفلاير (اختياري)', 'Der Tachostand ist freiwillig. Steht er da, zählt er statt der Kilometer oben.': 'العدّاد اختياري. إذا كتبته، يُحسب هو بدل الكيلومترات فوق.',
    'Unterschrift hinzufügen': 'إضافة التوقيع', 'Unterschrift entfernen': 'إزالة التوقيع',
    'Mit Unterschrift (sonst nur der Name)': 'مع توقيع (وإلا الاسم فقط)',
    'Neue Fahrt': 'رحلة جديدة', 'Rückfahrt gleich mit eintragen (gleiche Strecke)': 'تسجيل رحلة العودة معها (نفس المسافة)', 'Abrechnung und Export': 'كشف الحساب والتصدير', 'Fahrzeug': 'السيارة', 'Kennzeichen': 'رقم اللوحة',
    'Von': 'من', 'Start': 'نقطة الانطلاق', 'Rückfahrt': 'العودة', 'Umweg': 'طريق أطول', 'Anlass': 'المناسبة', 'Route': 'المسار', 'Tage': 'أيام',
    // Übersicht und Texte
    'Ausgaben ': 'المصاريف ', 'Gewinn': 'الربح', 'Offen': 'غير مدفوع', 'eingegangene Zahlungen': 'الدفعات الواردة', 'laut EÜR': 'حسب EÜR', 'Einnahmen − Ausgaben': 'الإيرادات − المصاريف', 'Einnahmen – Ausgaben': 'الإيرادات − المصاريف',
    'Zu erledigen': 'المطلوب إنجازه', 'Nichts offen.': 'لا شيء معلّق.', 'Kleinunternehmergrenze': 'حدّ Kleinunternehmer', 'Offene Rechnungen': 'فواتير غير مدفوعة', 'Als Tabelle': 'كجدول',
    'Mit der Maus über einen Monat fahren.': 'مرّر الماوس فوق أحد الأشهر.', 'Meine Vorlagen': 'قوالبي', 'Neue Vorlage: eine Rechnung ausfüllen und unten „Als Vorlage speichern“ wählen.': 'قالب جديد: املأ فاتورة ثم اختر «حفظ كقالب».',
    'Entwurf': 'مسودة', 'überfällig': 'متأخرة', 'Nächste freie Nummer': 'الرقم المتاح التالي', '(noch nicht als bezahlt markiert)': '(لم تُعلَّم كمدفوعة بعد)', 'Rechnung oder Quittung hier hineinziehen': 'اسحب الفاتورة أو الإيصال إلى هنا',
    'Foto oder PDF. Datum, Betrag und Händler werden auf diesem Mac ausgelesen.': 'صورة أو PDF. يُقرأ التاريخ والمبلغ والبائع على هذا الماك.', 'Neuer Beleg im Eingang:': 'إيصال جديد في الوارد:', 'fehlt': 'ناقص',
    'Fahrten mit dem eigenen Auto bitte nur im Fahrtenbuch erfassen (0,30 € je km decken Tanken usw. ab).': 'رحلات السيارة الخاصة تُسجَّل في دفتر الرحلات فقط (0,30 € لكل كم تغطي الوقود وغيره).',
    'Werte für die Anlage EÜR': 'القيم لنموذج Anlage EÜR', 'So geben Sie ab': 'طريقة التسليم', 'Monate': 'الأشهر', 'Alle Zahlungen (Reiter „Nummern“) und Ausgaben prüfen.': 'راجع كل الدفعات (صفحة «الأرقام») والمصاريف.',
    'Paket herunterladen (Zusammenfassung, CSV, Belege).': 'نزّل الحزمة (ملخص، CSV، إيصالات).', 'Auf elster.de anmelden und die Anlage EÜR zur Einkommensteuererklärung öffnen.': 'ادخل إلى elster.de وافتح Anlage EÜR ضمن التصريح الضريبي.',
    'Die Beträge in die genannten Zeilen eintragen, prüfen und selbst absenden.': 'أدخل المبالغ في السطور المذكورة، راجعها وأرسلها بنفسك.',
    'Die Nummer bleibt gleich. Der bisherige Stand wird aufbewahrt, eine ersetzte PDF bleibt mit „ALT“ vor dem Namen im Ordner.': 'الرقم لا يتغيّر. الحالة السابقة تُحفظ، وملف PDF المستبدَل يبقى في المجلد مع «ALT» قبل اسمه.',
    'Alle Rechnungen sind als bezahlt markiert.': 'كل الفواتير معلَّمة كمدفوعة.', 'Noch keine Nachweise.': 'لا توجد إثباتات بعد.', 'keine Umsatzsteuer (§ 19 UStG)': 'بلا ضريبة مبيعات (§ 19 UStG)',
    'Januar': 'كانون الثاني', 'Februar': 'شباط', 'März': 'آذار', 'April': 'نيسان', 'Mai': 'أيار', 'Juni': 'حزيران', 'Juli': 'تموز', 'August': 'آب', 'September': 'أيلول', 'Oktober': 'تشرين الأول', 'November': 'تشرين الثاني', 'Dezember': 'كانون الأول',
    'überfällige Rechnung(en)': 'فاتورة متأخرة', 'Rechnungsentwurf/-entwürfe': 'مسودة فاتورة', 'neue Belege im Eingang': 'إيصالات جديدة في الوارد', 'Ausgabe(n) ohne Beleg': 'مصروف بلا إيصال',
    'Notiz (z. B. Formular des Auftraggebers)': 'ملاحظة (مثلاً نموذج العميل)', 'Notiz (z. B. Formular des A': 'ملاحظة', 'z. B. Betrag laut Stundennachweis': 'مثلاً: المبلغ حسب كشف الساعات',
    'Begründung / Notiz': 'تبرير / ملاحظة', 'Auftraggeber (zum Weiterberechnen)': 'العميل (لإعادة الفوترة)', 'Fahrtkostenabrechnung zur Erstattung': 'كشف مصاريف السفر للتعويض', 'Fahrtenbuch fürs Finanzamt': 'دفتر الرحلات لدائرة الضرائب',
    'Innerhalb von 6 Monaten nach der Fahrt einreichen. Satz nach Vorgabe des Trägers (BRKG: 0,20 oder 0,30 €).': 'يُقدَّم خلال 6 أشهر بعد الرحلة. السعر حسب تعليمات الجهة (BRKG: 0,20 أو 0,30 €).',
    'LaNeMo-Fahrt(en) ohne vollständige Nachweise': 'رحلة LaNeMo بلا إثباتات كاملة', 'Wohin?': 'إلى أين؟', 'Wozu?': 'لأي غرض؟', 'Bei wem? (Person / Firma)': 'عند من؟ (شخص / جهة)', 'Tacho nach der Fahrt': 'العدّاد بعد الرحلة', 'Tacho vor der Fahrt': 'العدّاد قبل الرحلة',
    // Fragen des Browsers
    'Ungespeicherte Eingaben verwerfen?': 'تجاهل الإدخالات غير المحفوظة؟', 'Abschließen? Die Rechnung bekommt die nächste Nummer und kann danach nicht mehr geändert werden.': 'إنهاء؟ تأخذ الفاتورة الرقم التالي ولا يمكن تعديلها بعد ذلك.',
    'Diesen Entwurf löschen? Die gespeicherte PDF kommt mit in den Papierkorb.': 'حذف هذه المسودة؟ ملف PDF المحفوظ ينتقل معها إلى سلة المهملات.',
    'Diesen Entwurf (ohne Nummer) löschen?': 'حذف هذه المسودة (بلا رقم)؟', 'Name der Vorlage:': 'اسم القالب:', 'Vorlage gespeichert.': 'تم حفظ القالب.', 'Name der neuen Kategorie:': 'اسم الفئة الجديدة:',
    // Einstellungen
    'Sprache': 'اللغة', 'Deutsch': 'Deutsch', 'Arabisch': 'العربية', 'Erscheinung': 'المظهر', 'Automatisch': 'تلقائي', 'Dunkel': 'داكن', 'Hell': 'فاتح', 'Farbwelt': 'الألوان', 'Bewegung': 'الحركة', 'Lebhaft': 'حيوية', 'Ruhig': 'هادئة',
    'Schrift': 'حجم الخط', 'Normal': 'عادي', 'Groß': 'كبير', 'Startseite': 'صفحة البداية', 'Konto und Daten': 'الحساب والبيانات', 'Tiefsee': 'أعماق البحر', 'Smaragd': 'زمرّد وذهب', 'Violett': 'بنفسجي', 'Koralle': 'مرجاني',
    'Rechnungen und PDFs bleiben immer deutsch.': 'الفواتير وملفات PDF تبقى دائماً بالألمانية.', 'Folgt dem Gerät, oder immer dunkel oder hell.': 'يتبع إعداد الجهاز، أو دائماً داكن أو فاتح.',
    'Die Farben der Oberfläche. Die Farben der Rechnung stellst du beim Auftraggeber ein.': 'ألوان الواجهة. ألوان الفاتورة تُضبط عند العميل.', 'Ruhig schaltet Übergänge und Effekte ab.': '«هادئة» توقف الانتقالات والمؤثرات.',
    'Diese Seite öffnet sich nach dem Anmelden.': 'هذه الصفحة تفتح بعد تسجيل الدخول.', 'Diese Einstellungen gelten für dieses Gerät.': 'هذه الإعدادات تخص هذا الجهاز.', 'Angemeldet mit Microsoft. Die Daten liegen im OneDrive.': 'الدخول بحساب Microsoft. البيانات محفوظة في OneDrive.',
    'Auf Vorgaben zurücksetzen': 'إعادة الإعدادات الافتراضية', 'Größere Schrift in der ganzen Oberfläche.': 'خط أكبر في كل الواجهة.',
  };
  const MUSTER = [
    [/^Rechnung Nr\. (\d+) wirklich löschen\? Die Nummer wird wieder frei\. Ist die PDF im Ordner gespeichert, kommt sie mit in den Papierkorb\.$/, 'حذف الفاتورة رقم $1؟ يصبح الرقم متاحاً من جديد. إذا كان ملف PDF محفوظاً في المجلد ينتقل معها إلى سلة المهملات.'],
    [/^Gelöscht\. Diese PDF liegt aber noch im Ordner: (.+)$/, 'تم الحذف، لكن ملف PDF هذا ما زال في المجلد: $1'],
    [/^Nummer (\d+) vergeben$/, 'إصدار الرقم $1'], [/^(\d+) Rechnung\(en\)$/, '$1 فاتورة'], [/^Einnahmen (\d{4})$/, 'إيرادات $1'], [/^Gewinn (\d{4})$/, 'ربح $1'], [/^Monate (\d{4})$/, 'أشهر $1'],
    [/^versendet (\d\d\.\d\d\.\d{4})$/, 'أُرسلت $1'], [/^bezahlt (\d\d\.\d\d\.\d{4}): (.+)$/, 'دُفعت $1: $2'], [/^bezahlt am (\d\d\.\d\d\.\d{4})$/, 'دُفعت في $1'], [/^offen, versendet (\d\d\.\d\d\.\d{4})$/, 'غير مدفوعة، أُرسلت $1'], [/^offen$/, 'غير مدفوعة'],
    [/^Offene Posten: (\d+) · (.+)$/, 'غير المدفوع: $1 · $2'], [/^(.+) von (.+) eingegangen$/, 'ورد $1 من $2'], [/^Lücke: Nummer (\d+) ist nicht erklärt\.$/, 'فجوة: الرقم $1 بلا تفسير.'], [/^Rechnung (\d+) korrigieren$/, 'تصحيح الفاتورة $1'],
    [/^(\d+) Ausgaben · (.+)$/, '$1 مصاريف · $2'], [/^· (\d+) ohne Beleg$/, '· $1 بلا إيصال'], [/^(\d+) (Position|Positionen) · keine Umsatzsteuer \(§ 19 UStG\)$/, '$1 بند · بلا ضريبة مبيعات (§ 19 UStG)'],
    [/^Nachweise \((\d+)\)$/, 'الإثباتات ($1)'], [/^korrigiert am (\d\d?\.\d\d?\.\d{4}): (.*)$/, 'صُحّحت في $1: $2'], [/^Storno zu (\d+)$/, 'إلغاء للفاتورة $1'], [/^storniert durch (\d+)$/, 'أُلغيت بالفاتورة $1'],
    [/^Fahrzeug: (.+)$/, 'السيارة: $1'], [/^Einnahmen (.+) − Ausgaben (.+)$/, 'الإيرادات $1 − المصاريف $2'], [/^(\d+) (überfällige Rechnung\(en\)|Rechnungsentwurf\/-entwürfe|neue Belege im Eingang|Ausgabe\(n\) ohne Beleg)$/, (m, n, was) => `${n} ${WB[was]}`],
    [/^Eingegangen (\d{4}): (.+) \(Grenze (.+)\)$/, 'الوارد $1: $2 (الحد $3)'], [/^Eingegangen (\d{4}): (.+) \(laufendes Jahr höchstens (.+)\)$/, 'الوارد $1: $2 (الحد الأقصى للسنة الجارية $3)'],
    [/^Mehr Angaben \(Start (.+), Tacho\)$/, 'تفاصيل أكثر (الانطلاق $1، العدّاد)'], [/^(\d+) km hin und zurück = (.+)$/, '$1 كم ذهاب وعودة = $2'], [/^(\d+) LaNeMo-Fahrt\(en\) ohne vollständige Nachweise$/, '$1 رحلة LaNeMo بلا إثباتات كاملة'],
    [/^(\S+) bearbeiten$/, 'تعديل $1'], [/^(\d+): Versendet am \(leer = zurücksetzen\)$/, '$1: تاريخ الإرسال (فارغ = إلغاء)'], [/^(\d+): Bezahlt am \(leer = zurücksetzen\)$/, '$1: تاريخ الدفع (فارغ = إلغاء)'], [/^(\d+): Bezahlter Betrag in €$/, '$1: المبلغ المدفوع €'],
    [/^Stornorechnung zu (\d+) als Entwurf anlegen\?$/, 'إنشاء فاتورة إلغاء للفاتورة $1 كمسودة؟'], [/^Daten: (.+)$/, 'البيانات: $1'], [/^Stand (\d\d:\d\d)$/, 'آخر تحديث $1'],
  ];
  const t = (text, ort) => {
    if (e.sprache !== 'ar' || !text) return text;
    const kern = text.trim();
    if (ort && kern === 'Auftraggeber') return text.replace(kern, 'العملاء');   // als Name der Seite: Mehrzahl
    if (!kern || !/[A-Za-zÄÖÜäöü]/.test(kern)) return text;
    let neu = WB[kern];
    if (neu === undefined) for (const [muster, ersatz] of MUSTER) if (muster.test(kern)) { neu = kern.replace(muster, ersatz); break; }
    return neu === undefined ? text : text.replace(kern, neu);
  };
  const fertig = new WeakSet();
  function uebersetzen(wurzel = document.body) {
    if (e.sprache !== 'ar') return;
    const lauf = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT, { acceptNode: k => fertig.has(k) || k.parentElement?.closest('script, style, svg, iframe, textarea, [data-roh]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for (let k = lauf.nextNode(); k; k = lauf.nextNode()) { fertig.add(k); const neu = t(k.nodeValue, !!k.parentElement.closest('nav, h1, .blatt, option')); if (neu !== k.nodeValue) k.nodeValue = neu; }
    for (const el of wurzel.querySelectorAll('[placeholder], [aria-label], [title]')) for (const a of ['placeholder', 'aria-label', 'title']) {
      const w = el.getAttribute(a); if (w) { const neu = t(w); if (neu !== w) el.setAttribute(a, neu); }
    }
  }
  if (e.sprache === 'ar') {
    for (const f of ['confirm', 'prompt', 'alert']) { const alt = window[f].bind(window); window[f] = (text, ...rest) => alt(t(String(text ?? '')), ...rest); }
    let geplant;
    const start = () => { new MutationObserver(() => { cancelAnimationFrame(geplant); geplant = requestAnimationFrame(() => requestAnimationFrame(() => uebersetzen())); }).observe(document.body, { childList: true, subtree: true }); uebersetzen(); };
    document.body ? start() : addEventListener('DOMContentLoaded', start);
  }

  // ---------- Seite „Einstellungen“ ----------
  const neu = (tag, attrs = {}, ...kinder) => { const x = Object.assign(document.createElement(tag), attrs); x.append(...kinder.filter(k => k != null)); return x; };
  const bild = pfad => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', pfad); s.append(p); return s; };
  const RAD = 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M14 4v4M6 10v4M16 16v4';
  const FARBEN = [['orient', 'Orient', '#054239', '#d8c388'], ['tiefsee', 'Tiefsee', '#0b1420', '#37d6c3'], ['smaragd', 'Smaragd', '#0a1a13', '#e3b955'], ['violett', 'Violett', '#100e20', '#b39dff'], ['koralle', 'Koralle', '#1b1110', '#ff8f73']];

  function wahl(name, werte, nachher) {
    const reihe = neu('div', { className: 'wahl', role: 'group' });
    const malen = () => { for (const k of reihe.children) k.setAttribute('aria-pressed', k.dataset.wert === e[name]); reihe.style.setProperty('--i', werte.findIndex(w => w[0] === e[name])); reihe.style.setProperty('--n', werte.length); };
    for (const [wert, text] of werte) reihe.append(neu('button', { type: 'button', textContent: text, onclick: () => { setzen(name, wert); malen(); nachher?.(); } }));
    for (const [i, k] of [...reihe.children].entries()) { k.dataset.wert = werte[i][0]; k.dataset.bild = ''; }
    malen();
    return reihe;
  }
  const karte = (titel, hinweis, inhalt) => neu('section', { className: 'karte einstellung' }, neu('h2', { textContent: titel }), neu('p', { className: 'klein', textContent: hinweis }), inhalt);

  function seite() {
    const neuStart = () => location.reload();   // die Sprache greift überall erst nach dem Neuladen
    const muster = neu('div', { className: 'farbwahl', role: 'group' });
    const malen = () => { for (const k of muster.children) k.setAttribute('aria-pressed', k.dataset.wert === e.farbe); };
    for (const [wert, name, grund, akzent] of FARBEN) {
      const k = neu('button', { type: 'button', onclick: () => { setzen('farbe', wert); malen(); } }, neu('i', { style: `background: linear-gradient(135deg, ${grund} 55%, ${akzent} 55%)` }), name);
      k.dataset.wert = wert; k.dataset.bild = ''; muster.append(k);
    }
    malen();
    const start = neu('select', { ariaLabel: 'Startseite', onchange: () => setzen('start', start.value) });
    for (const b of document.querySelectorAll('aside nav button[id^="tab-"]:not(#tab-einstellungen)')) start.append(neu('option', { value: b.id, textContent: b.textContent.trim(), selected: b.id === e.start }));
    return [
      karte('Sprache', 'Rechnungen und PDFs bleiben immer deutsch.', wahl('sprache', [['de', 'Deutsch'], ['ar', 'العربية']], neuStart)),
      karte('Erscheinung', 'Folgt dem Gerät, oder immer dunkel oder hell.', wahl('modus', [['auto', 'Automatisch'], ['dunkel', 'Dunkel'], ['hell', 'Hell']])),
      karte('Farbwelt', 'Die Farben der Oberfläche. Die Farben der Rechnung stellst du beim Auftraggeber ein.', muster),
      karte('Bewegung', 'Ruhig schaltet Übergänge und Effekte ab.', wahl('bewegung', [['lebhaft', 'Lebhaft'], ['ruhig', 'Ruhig']])),
      karte('Schrift', 'Größere Schrift in der ganzen Oberfläche.', wahl('schrift', [['normal', 'Normal'], ['gross', 'Groß']])),
      karte('Startseite', 'Diese Seite öffnet sich nach dem Anmelden.', start),
      karte('Konto und Daten', 'Angemeldet mit Microsoft. Die Daten liegen im OneDrive.', neu('div', { className: 'schnell' },
        neu('button', { type: 'button', textContent: 'Neu laden', onclick: () => location.reload() }),
        neu('button', { type: 'button', textContent: 'Abmelden', onclick: () => document.querySelector('.webknoepfe button:last-child')?.click() }),
        neu('button', { type: 'button', className: 'still', textContent: 'Auf Vorgaben zurücksetzen', onclick: () => { try { localStorage.removeItem('einstellungen'); } catch { /* nichts zu löschen */ } location.reload(); } }))),
      neu('p', { className: 'klein', textContent: 'Diese Einstellungen gelten für dieses Gerät.' }),
    ];
  }

  // Reiter in die Seitenleiste hängen (am Telefon landet er unter „Mehr“) und die gewählte Startseite öffnen.
  function einbauen() {
    const nav = document.querySelector('aside nav');
    const knopf = neu('button', { id: 'tab-einstellungen', type: 'button' }, bild(RAD), 'Einstellungen');
    knopf.onclick = () => {
      document.getElementById('meldung').textContent = '';
      document.getElementById('titel').textContent = 'Einstellungen';
      document.getElementById('inhalt').replaceChildren(...seite());
    };
    nav.append(knopf);
  }
  // Gewählte Startseite öffnen, sobald die Übersicht einmal steht (sonst würde sie die Seite gleich wieder überschreiben).
  function startseite() {
    if (e.start === 'tab-start' || !document.getElementById(e.start)) return;
    const inhalt = document.getElementById('inhalt'), bis = Date.now() + 4000;
    const warten = () => inhalt.children.length || Date.now() > bis ? document.getElementById(e.start).click() : setTimeout(warten, 50);
    warten();
  }

  return { einbauen, startseite, uebersetzen, t, wert: name => e[name] };
})();
