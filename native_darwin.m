#import <Cocoa/Cocoa.h>
#import <Quartz/Quartz.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <dlfcn.h>
#import <objc/message.h>
#import "native_darwin.h"
#include "_cgo_export.h"

// ---------- Menü ----------

// Wails legt die Standardeinträge nur auf Englisch an.
static void translate(NSMenu *menu, NSDictionary *words) {
	for (NSMenuItem *item in menu.itemArray) {
		NSString *german = words[item.title];
		if (german) {
			item.title = german;
			item.submenu.title = german;
		}
		if (item.submenu) translate(item.submenu, words);
	}
}

/// Der erste Eintrag ist „Öffnen“, alle anderen brauchen ein Dokument.
void setMenu(bool open, bool document) {
	dispatch_async(dispatch_get_main_queue(), ^{
		NSArray<NSMenuItem *> *items = [NSApp.mainMenu itemWithTitle:@"Ablage"].submenu.itemArray;
		for (NSMenuItem *item in items) item.enabled = item == items.firstObject ? open : document;
	});
}

// ---------- Standardprogramm für PDFs ----------

bool isDefault(void) {
	NSURL *app = [NSWorkspace.sharedWorkspace URLForApplicationToOpenContentType:UTTypePDF];
	return app && [[NSBundle bundleWithURL:app].bundleIdentifier isEqual:NSBundle.mainBundle.bundleIdentifier];
}

/// Wartet auf die Antwort von macOS, darf also nicht im Hauptthread laufen.
bool makeDefault(void) {
	__block bool done = false;
	dispatch_semaphore_t answered = dispatch_semaphore_create(0);
	[NSWorkspace.sharedWorkspace setDefaultApplicationAtURL:NSBundle.mainBundle.bundleURL toOpenContentType:UTTypePDF completionHandler:^(NSError *error) {
		done = !error;
		dispatch_semaphore_signal(answered);
	}];
	dispatch_semaphore_wait(answered, DISPATCH_TIME_FOREVER);
	return done;
}

// ---------- Unterschrift von iPhone oder iPad ----------

static NSWindow *mainWindow(void) {
	for (NSWindow *window in NSApp.windows) if ([window isKindOfClass:NSClassFromString(@"WailsWindow")]) return window;
	return nil;
}

/// Hängt hinter der Webansicht in der Antwortkette und nimmt Bilder von Apples „Vom iPhone oder iPad importieren“ an.
@interface PaperSkipReceiver : NSResponder <NSServicesMenuRequestor>
@end

@implementation PaperSkipReceiver
- (id)validRequestorForSendType:(NSPasteboardType)sendType returnType:(NSPasteboardType)returnType {
	if (!sendType.length && returnType && [NSImage.imageTypes containsObject:returnType]) return self;
	return [super validRequestorForSendType:sendType returnType:returnType];
}

- (BOOL)readSelectionFromPasteboard:(NSPasteboard *)pasteboard {
	NSImage *image = [[NSImage alloc] initWithPasteboard:pasteboard];
	CGImageRef source = [image CGImageForProposedRect:NULL context:nil hints:nil];
	if (!source) return NO;
	// Fotos vom iPhone sind riesig, für eine Unterschrift reichen 2000 Pixel.
	CGFloat scale = MIN(1, 2000.0 / MAX(CGImageGetWidth(source), CGImageGetHeight(source)));
	NSInteger width = MAX(1, CGImageGetWidth(source) * scale), height = MAX(1, CGImageGetHeight(source) * scale);
	NSBitmapImageRep *rep = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:NULL pixelsWide:width pixelsHigh:height bitsPerSample:8
		samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSDeviceRGBColorSpace bytesPerRow:0 bitsPerPixel:0];
	NSGraphicsContext *context = [NSGraphicsContext graphicsContextWithBitmapImageRep:rep];
	CGContextSetInterpolationQuality(context.CGContext, kCGInterpolationHigh);
	CGContextDrawImage(context.CGContext, CGRectMake(0, 0, width, height), source);
	NSData *png = [rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
	if (!png) return NO;
	signatureArrived((char *)[png base64EncodedStringWithOptions:0].UTF8String);
	return YES;
}

- (void)openSettings:(id)sender { settingsRequested(); }

/// „Mit PaperSkip unterschreiben“ im Rechtsklick-Menü des Finders, angemeldet als NSServices in der Info.plist.
- (void)unterschreiben:(NSPasteboard *)pasteboard userData:(NSString *)userData error:(NSString **)error {
	NSArray<NSURL *> *files = [pasteboard readObjectsForClasses:@[NSURL.class] options:@{NSPasteboardURLReadingFileURLsOnlyKey: @YES}];
	if (!files.count) return;
	[NSApp activateIgnoringOtherApps:YES];
	[mainWindow() makeKeyAndOrderFront:nil];
	signRequested((char *)[[files valueForKey:@"path"] componentsJoinedByString:@"\n"].UTF8String);
}
@end

static PaperSkipReceiver *receiver;
static NSMenuItem *import;

void setupNative(void) {
	dispatch_async(dispatch_get_main_queue(), ^{
		if (receiver) return;
		translate(NSApp.mainMenu, @{
			@"Hide PaperSkip": @"PaperSkip ausblenden", @"Hide Others": @"Andere ausblenden", @"Show All": @"Alle einblenden", @"Quit PaperSkip": @"PaperSkip beenden",
			@"Edit": @"Bearbeiten", @"Undo": @"Widerrufen", @"Redo": @"Wiederholen", @"Cut": @"Ausschneiden", @"Copy": @"Kopieren", @"Paste": @"Einsetzen",
			@"Paste and Match Style": @"Einsetzen und Stil anpassen", @"Delete": @"Löschen", @"Select All": @"Alles auswählen",
			@"Speech": @"Sprachausgabe", @"Start Speaking": @"Sprachausgabe starten", @"Stop Speaking": @"Sprachausgabe stoppen",
			@"Window": @"Fenster", @"Minimize": @"Im Dock ablegen", @"Zoom": @"Zoomen", @"Full Screen": @"Vollbild",
		});

		NSView *content = mainWindow().contentView;
		receiver = [PaperSkipReceiver new];
		receiver.nextResponder = content.nextResponder;
		content.nextResponder = receiver;
		NSApp.servicesProvider = receiver;
		NSUpdateDynamicServices(); // sonst kennt der Finder den Eintrag erst nach der nächsten Anmeldung

		NSMenu *own = NSApp.mainMenu.itemArray.firstObject.submenu;
		NSInteger place = MAX(0, [own indexOfItemWithTitle:@"PaperSkip ausblenden"]);
		[own insertItem:NSMenuItem.separatorItem atIndex:place];
		[own insertItemWithTitle:@"Einstellungen …" action:@selector(openSettings:) keyEquivalent:@"," atIndex:place].target = receiver;

		// AppKit füllt den Eintrag mit dieser Kennung selbst, richtet ihn aber nur beim Setzen der Menüleiste ein.
		import = [[NSMenuItem alloc] initWithTitle:@"Vom iPhone oder iPad" action:nil keyEquivalent:@""];
		import.identifier = NSMenuItemImportFromDeviceIdentifier;
		import.hidden = YES;
		NSMenu *edit = [NSApp.mainMenu itemWithTitle:@"Bearbeiten"].submenu;
		[edit addItem:import];
		NSMenu *bar = NSApp.mainMenu;
		NSApp.mainMenu = nil;
		NSApp.mainMenu = bar;
	});
}

/// Fragt die Geräte frisch ab, denn Apples Gerätedienst beendet sich bei Nichtgebrauch und meldet dann nichts Neues.
/// Der Aufruf ist nicht öffentlich. Fehlt er in einem künftigen macOS, gilt der Stand, den AppKit selbst abgefragt hat.
void wakeDevices(void) {
	@autoreleasepool {
		dlopen("/System/Library/PrivateFrameworks/SidecarCore.framework/SidecarCore", RTLD_LAZY);
		Class device = NSClassFromString(@"SidecarDevice");
		SEL fetch = NSSelectorFromString(@"allDevicesByForcingFetchFromRelay:");
		if ([device respondsToSelector:fetch]) ((id (*)(id, SEL, BOOL))objc_msgSend)(device, fetch, YES);
	}
}

int deviceChoices(void) {
	__block int count = 0;
	dispatch_sync(dispatch_get_main_queue(), ^{
		[import.menu update];
		[import.submenu update];
		for (NSMenuItem *item in import.submenu.itemArray) count += item.enabled && !item.separatorItem;
	});
	return count;
}

void showDevices(void) {
	dispatch_async(dispatch_get_main_queue(), ^{
		[import.submenu popUpMenuPositioningItem:nil atLocation:NSEvent.mouseLocation inView:nil];
	});
}

/// Startet „Zeichnung hinzufügen“ ohne Umweg über das Menü, wenn nur ein Gerät in Frage kommt.
/// Die Kennung ist nicht dokumentiert. Fehlt sie in einem künftigen macOS, bleibt es beim Menü.
bool startSketch(void) {
	__block NSInteger found = -1;
	__block int count = 0;
	dispatch_sync(dispatch_get_main_queue(), ^{
		for (NSMenuItem *item in import.submenu.itemArray) {
			id service = item.representedObject;
			if (!item.enabled || ![service respondsToSelector:@selector(title)] || ![[service title] isEqual:@"SidecarServiceNameSketch"]) continue;
			found = [import.submenu indexOfItem:item];
			count++;
		}
		if (count == 1) [import.submenu performActionForItemAtIndex:found];
	});
	return count == 1;
}

// ---------- Drucken und E-Mail ----------

bool printPDF(const void *bytes, int length, const char *title) {
	PDFDocument *document = [[PDFDocument alloc] initWithData:[NSData dataWithBytes:bytes length:length]];
	NSString *name = @(title);
	if (!document) return false;
	dispatch_async(dispatch_get_main_queue(), ^{
		NSPrintOperation *operation = [document printOperationForPrintInfo:[NSPrintInfo.sharedPrintInfo copy] scalingMode:kPDFPrintPageScaleDownToFit autoRotate:YES];
		operation.jobTitle = name;
		[operation runOperationModalForWindow:mainWindow() delegate:nil didRunSelector:NULL contextInfo:NULL];
	});
	return true;
}

void composeMail(const char *paths) {
	NSMutableArray *files = [NSMutableArray new];
	for (NSString *path in [@(paths) componentsSeparatedByString:@"\n"]) [files addObject:[NSURL fileURLWithPath:path]];
	dispatch_async(dispatch_get_main_queue(), ^{
		[[NSSharingService sharingServiceNamed:NSSharingServiceNameComposeEmail] performWithItems:files];
	});
}
