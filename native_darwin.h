#include <stdbool.h>
#include <stdlib.h>

char *preferredLanguage(void);
void nameMenus(const char *language, const char *words);
void setupNative(void);
void setMenu(bool open, bool document);
bool isDefault(void);
bool buttonsRight(void);
bool makeDefault(void);
void wakeDevices(void);
int offerDevices(bool sketch, const char *title);
bool printPDF(const void *bytes, int length, const char *title);
void composeMail(const char *paths);
