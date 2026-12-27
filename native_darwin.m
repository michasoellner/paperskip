#import <Cocoa/Cocoa.h>
#import <ImageIO/ImageIO.h>
#import <Quartz/Quartz.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <dlfcn.h>
#import <objc/message.h>
#import "native_darwin.h"
#include "_cgo_export.h"

// ---------- Menü ----------

static NSDictionary<NSString *, NSString *> *words; // Titel in irgendeiner Sprache → Titel in der eingestellten, siehe menuWords in sprache.go

static void translate(NSMenu *menu) {
	for (NSMenuItem *item in menu.itemArray) {
		NSString *title = words[item.title];
		if (title) {
			item.title = title;
			item.submenu.title = title;
		}
		if (item.submenu) translate(item.submenu);
	}
}

char *preferredLanguage(void) { @autoreleasepool { return strdup((NSLocale.preferredLanguages.firstObject ?: @"en").UTF8String); } }

/// Stellt die Menüleiste um. Was macOS selbst beschriftet, etwa der Dialog zum Sichern, liest die Sprache beim nächsten Start aus AppleLanguages.
/// Das Land bleibt dabei das des Computers, es bestimmt zum Beispiel, wie Excel-Dateien Zahlen und Tage zeigen.
/// Albanisch und Kurdisch bietet macOS nicht an. Eingetragen kämen seine Dialoge auf Englisch, ohne Eintrag bleiben sie in der Sprache des Computers.
void nameMenus(const char *language, const char *list) {
	NSString *name = @(language), *land = [NSLocale.currentLocale objectForKey:NSLocaleCountryCode];
	NSDictionary *fresh = [NSJSONSerialization JSONObjectWithData:[@(list) dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
	NSUserDefaults *settings = NSUserDefaults.standardUserDefaults;
	NSArray *own = [settings persistentDomainForName:NSGlobalDomain][@"AppleLanguages"] ?: @[];
	if (![[NSBundle bundleForClass:NSApplication.class].localizations containsObject:name]) [settings removeObjectForKey:@"AppleLanguages"];
	else [settings setObject:[@[land ? [NSString stringWithFormat:@"%@-%@", name, land] : name] arrayByAddingObjectsFromArray:own] forKey:@"AppleLanguages"];
	dispatch_async(dispatch_get_main_queue(), ^{
		words = fresh;
		translate(NSApp.mainMenu);
	});
}

/// Die ersten beiden Einträge holen etwas herein, alle anderen brauchen ein Dokument.
void setMenu(bool open, bool document) {
	dispatch_async(dispatch_get_main_queue(), ^{
		NSArray<NSMenuItem *> *items = [NSApp.mainMenu itemAtIndex:1].submenu.itemArray; // hinter dem Programmmenü, siehe main.go
		for (NSMenuItem *item in items) item.enabled = [items indexOfObject:item] < 2 ? open : document;
	});
}

// ---------- Standardprogramm für PDFs ----------

bool isDefault(void) {
	NSURL *app = [NSWorkspace.sharedWorkspace URLForApplicationToOpenContentType:UTTypePDF];
	return app && [[NSBundle bundleWithURL:app].bundleIdentifier isEqual:NSBundle.mainBundle.bundleIdentifier];
}

/// Fragt im Hauptthread nach, darf also nicht selbst dort laufen.
bool buttonsRight(void) {
	__block bool right = false;
	dispatch_sync(dispatch_get_main_queue(), ^{ right = NSApp.windows.firstObject.windowTitlebarLayoutDirection == NSUserInterfaceLayoutDirectionRightToLeft; });
	return right;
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

// ---------- Vom iPhone oder iPad ----------

static NSWindow *mainWindow(void) {
	for (NSWindow *window in NSApp.windows) if ([window isKindOfClass:NSClassFromString(@"WailsWindow")]) return window;
	return nil;
}

/// Der Dateityp, der gerade erwartet wird. Danach richtet sich, was macOS vom Gerät anbietet: PNG eine Zeichnung, JPEG ein Foto, PDF einen Scan.
static NSPasteboardType awaited;

/// Fotos vom iPhone sind riesig und liegen in der Datei oft auf der Seite. Für ein A4-Blatt reichen 3000 Pixel.
static NSData *photo(NSData *data) {
	CGImageSourceRef source = CGImageSourceCreateWithData((__bridge CFDataRef)data, NULL);
	if (!source) return nil;
	CGImageRef image = CGImageSourceCreateThumbnailAtIndex(source, 0, (__bridge CFDictionaryRef)@{
		(id)kCGImageSourceCreateThumbnailFromImageAlways: @YES, (id)kCGImageSourceCreateThumbnailWithTransform: @YES, (id)kCGImageSourceThumbnailMaxPixelSize: @3000,
	});
	CFRelease(source);
	if (!image) return nil;
	NSBitmapImageRep *rep = [[NSBitmapImageRep alloc] initWithCGImage:image];
	CGImageRelease(image);
	rep = [rep bitmapImageRepByConvertingToColorSpace:NSColorSpace.sRGBColorSpace renderingIntent:NSColorRenderingIntentDefault];
	return [rep representationUsingType:NSBitmapImageFileTypeJPEG properties:@{NSImageCompressionFactor: @0.8}];
}

/// Hängt hinter der Webansicht in der Antwortkette und nimmt an, was über Apples „Vom iPhone oder iPad importieren“ kommt.
@interface PaperSkipReceiver : NSResponder <NSServicesMenuRequestor>
@end

@implementation PaperSkipReceiver
- (id)validRequestorForSendType:(NSPasteboardType)sendType returnType:(NSPasteboardType)returnType {
	if (!sendType.length && returnType && [returnType isEqual:awaited]) return self;
	return [super validRequestorForSendType:sendType returnType:returnType];
}

- (BOOL)readSelectionFromPasteboard:(NSPasteboard *)pasteboard {
	return [pasteboard availableTypeFromArray:@[NSPasteboardTypePDF, UTTypeJPEG.identifier]] ? [self readPages:pasteboard] : [self readSketch:pasteboard];
}

- (BOOL)readPages:(NSPasteboard *)pasteboard {
	NSMutableArray<NSString *> *pages = [NSMutableArray new];
	bool scan = [pasteboard availableTypeFromArray:@[NSPasteboardTypePDF]];
	for (NSPasteboardItem *item in pasteboard.pasteboardItems) {
		NSData *data = [item dataForType:scan ? NSPasteboardTypePDF : UTTypeJPEG.identifier];
		if (data && !scan) data = photo(data);
		if (data) [pages addObject:[data base64EncodedStringWithOptions:0]];
	}
	if (!pages.count) return NO;
	pagesArrived((char *)[pages componentsJoinedByString:@"\n"].UTF8String, scan);
	return YES;
}

- (BOOL)readSketch:(NSPasteboard *)pasteboard {
	NSImage *image = [[NSImage alloc] initWithPasteboard:pasteboard];
	CGImageRef source = [image CGImageForProposedRect:NULL context:nil hints:nil];
	if (!source) return NO;
	// Für eine Unterschrift reichen 2000 Pixel.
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

/// Ein Eintrag aus dem Menü von offers. Apples Aktion kehrt erst zurück, wenn das Bild da ist. Aus dem Menü heraus stünde so lange die ganze App.
- (void)startOnDevice:(NSMenuItem *)choice { [self performSelector:@selector(run:) withObject:choice afterDelay:0]; }

- (void)run:(NSMenuItem *)choice {
	NSMenuItem *item = choice.representedObject;
	awaited = choice.identifier;
	[NSApp sendAction:item.action to:item.target from:item];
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
		NSView *content = mainWindow().contentView;
		receiver = [PaperSkipReceiver new];
		receiver.nextResponder = content.nextResponder;
		content.nextResponder = receiver;
		NSApp.servicesProvider = receiver;
		NSUpdateDynamicServices(); // sonst kennt der Finder den Eintrag erst nach der nächsten Anmeldung

		NSMenu *own = NSApp.mainMenu.itemArray.firstObject.submenu;
		NSInteger place = MAX(0, [own indexOfItemWithTitle:words[@"Hide PaperSkip"] ?: @"Hide PaperSkip"]);
		[own insertItem:NSMenuItem.separatorItem atIndex:place];
		[own insertItemWithTitle:@"Einstellungen …" action:@selector(openSettings:) keyEquivalent:@"," atIndex:place].target = receiver;

		// AppKit füllt den Eintrag mit dieser Kennung selbst, richtet ihn aber nur beim Setzen der Menüleiste ein.
		import = [[NSMenuItem alloc] initWithTitle:@"Vom iPhone oder iPad" action:nil keyEquivalent:@""];
		import.identifier = NSMenuItemImportFromDeviceIdentifier;
		import.hidden = YES;
		[[NSApp.mainMenu itemAtIndex:2].submenu addItem:import];
		translate(NSApp.mainMenu);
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

/// Was die Geräte in der Nähe zu diesen Dateitypen anbieten, je Gerät ein Abschnitt. Apples eigenes Menü zeigt immer alles und sperrt nur, was nicht passt.
static NSMenu *offers(NSArray<NSPasteboardType> *types, NSString *title) {
	NSPasteboardType before = awaited;
	NSArray<NSMenuItem *> *items = @[];
	NSMutableDictionary<NSNumber *, NSPasteboardType> *found = [NSMutableDictionary new];
	for (awaited in types) {
		[import.menu update];
		[import.submenu update];
		items = import.submenu.itemArray;
		[items enumerateObjectsUsingBlock:^(NSMenuItem *item, NSUInteger i, BOOL *stop) {
			if (item.enabled && item.representedObject && !found[@(i)]) found[@(i)] = awaited;
		}];
	}
	awaited = before;

	NSMenu *menu = [NSMenu new];
	menu.autoenablesItems = NO;
	__block NSString *device;
	[items enumerateObjectsUsingBlock:^(NSMenuItem *item, NSUInteger i, BOOL *stop) {
		if (!item.representedObject) { if (!item.separatorItem) device = item.title; return; }
		if (!found[@(i)]) return;
		if (device) {
			if (menu.numberOfItems) [menu addItem:NSMenuItem.separatorItem];
			[menu addItemWithTitle:device action:nil keyEquivalent:@""].enabled = NO;
			device = nil;
		}
		NSMenuItem *choice = [menu addItemWithTitle:title ?: item.title action:@selector(startOnDevice:) keyEquivalent:@""];
		choice.target = receiver;
		choice.image = item.image;
		choice.representedObject = item;
		choice.identifier = found[@(i)];
	}];
	return menu;
}

/// `sketch`: eine Unterschrift zeichnen, sonst Foto oder Scan. 0: kein Gerät da, 1: startet auf dem einzigen Gerät, 2: Auswahl am Mauszeiger.
int offerDevices(bool sketch, const char *title) {
	NSString *name = @(title);
	__block int answer = 0;
	dispatch_sync(dispatch_get_main_queue(), ^{
		NSMenu *menu = sketch ? offers(@[NSPasteboardTypePNG], name) : offers(@[NSPasteboardTypePDF, UTTypeJPEG.identifier], nil);
		if (!menu.numberOfItems) return;
		answer = sketch && menu.numberOfItems == 2 ? 1 : 2; // Name des Geräts und ein Eintrag
		if (answer == 1) [receiver startOnDevice:menu.itemArray.lastObject];
		else dispatch_async(dispatch_get_main_queue(), ^{ [menu popUpMenuPositioningItem:nil atLocation:NSEvent.mouseLocation inView:nil]; });
	});
	return answer;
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
