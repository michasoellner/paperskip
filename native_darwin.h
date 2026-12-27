#include <stdbool.h>

void setupNative(void);
void setMenu(bool open, bool document);
bool isDefault(void);
bool makeDefault(void);
void wakeDevices(void);
int deviceChoices(void);
void showDevices(void);
bool startSketch(void);
bool printPDF(const void *bytes, int length, const char *title);
void composeMail(const char *paths);
