/**
 * ================================================================
 * LifeOS Local Storage Engine (IndexedDB + Local File System Sync)
 * 100% محلي - بدون أي سيرفر خارجي - سعة غير محدودة وأمان كامل
 * ================================================================
 */

const LifeOS_DB = {
    dbName: 'LifeOS_Database',
    dbVersion: 1,
    db: null,

    // 1. تشغيل وتهيئة قاعدة البيانات المحلية
    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                // إنشاء مخزن رئيسي لبيانات النظام والمستخدمين
                if (!db.objectStoreNames.contains('system_data')) {
                    db.createObjectStore('system_data', { keyPath: 'key' });
                }
                // مخزن للنسخ الاحتياطية وسجلات التراجع
                if (!db.objectStoreNames.contains('backups')) {
                    db.createObjectStore('backups', { keyPath: 'id', autoIncrement: true });
                }
            };

            request.onsuccess = (event) => {
                this.db = event.target.result;
                console.log('✅ تم تشغيل قاعدة بيانات LifeOS المحلية بنجاح.');
                resolve(this.db);
            };

            request.onerror = (event) => {
                console.error('❌ خطأ في فتح قاعدة البيانات:', event.target.error);
                reject(event.target.error);
            };
        });
    },

    // 2. حفظ البيانات بالكامل (Save)
    async save(data) {
        if (!this.db) await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction('system_data', 'readwrite');
            const store = tx.objectStore('system_data');
            const record = {
                key: 'MAIN_DATA',
                payload: data,
                lastUpdated: new Date().toISOString()
            };
            const request = store.put(record);

            request.onsuccess = () => {
                // حفظ نسخة احتياطية في localStorage كأمان إضافي مزدوج
                try {
                    localStorage.setItem('LIFEOS_FALLBACK_BACKUP', JSON.stringify(data));
                } catch (e) {
                    console.warn('تنبيه: حجم البيانات أكبر من مساحة localStorage ولكنها محفوظة في IndexedDB بأمان.');
                }
                resolve(true);
            };

            request.onerror = (e) => reject(e.target.error);
        });
    },

    // 3. جلب واسترجاع البيانات (Load)
    async load(defaultFallback) {
        if (!this.db) await this.init();
        return new Promise((resolve) => {
            const tx = this.db.transaction('system_data', 'readonly');
            const store = tx.objectStore('system_data');
            const request = store.get('MAIN_DATA');

            request.onsuccess = () => {
                if (request.result && request.result.payload) {
                    resolve(request.result.payload);
                } else {
                    // إذا كان الموقع يفتح لأول مرة، نبحث في النسخة الاحتياطية أو نعيد البيانات الافتراضية
                    const localBackup = localStorage.getItem('LIFEOS_FALLBACK_BACKUP');
                    if (localBackup) {
                        try {
                            resolve(JSON.parse(localBackup));
                            return;
                        } catch (err) {}
                    }
                    resolve(defaultFallback);
                }
            };

            request.onerror = () => {
                resolve(defaultFallback);
            };
        });
    },

    // 4. ميزة حفظ لقطة احتياطية تلقائية (Create Snapshot)
    async createSnapshot(data) {
        if (!this.db) await this.init();
        const tx = this.db.transaction('backups', 'readwrite');
        const store = tx.objectStore('backups');
        store.add({
            timestamp: new Date().toISOString(),
            dataSnapshot: data
        });
    },

    // 5. ربط وحفظ تلقائي داخل ملف حقيقي على جهاز الكمبيوتر (File System Access)
    fileHandle: null,
    async linkLocalFile(data) {
        try {
            if ('showSaveFilePicker' in window) {
                this.fileHandle = await window.showSaveFilePicker({
                    suggestedName: 'lifeos_live_data.json',
                    types: [{
                        description: 'JSON Files',
                        accept: { 'application/json': ['.json'] }
                    }]
                });
                await this.writeToLinkedFile(data);
                alert('📁 تم ربط الملف بجهازك بنجاح! سيتم التحديث المباشر إليه.');
            } else {
                alert('⚠️ متصفحك الحالي لا يدعم ميزة الربط الحي بالملفات، لكن البيانات محفوظة بأمان داخل ذاكرة المتصفح.');
            }
        } catch (err) {
            console.log('تم إلغاء اختيار الملف');
        }
    },

    async writeToLinkedFile(data) {
        if (!this.fileHandle) return;
        try {
            const writable = await this.fileHandle.createWritable();
            await writable.write(JSON.stringify(data, null, 2));
            await writable.close();
        } catch (e) {
            console.error('فشل الكتابة إلى الملف المرتبط:', e);
        }
    }
};

// إتاحة المحرك عالمياً
window.LifeOS_DB = LifeOS_DB;