import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'omr_view.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Color(0xFF1E3A8A),
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: Color(0xFFF8FAFC),
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );
  runApp(const OMRManagerApp());
}

class OMRManagerApp extends StatelessWidget {
  const OMRManagerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'OMR Manager - Mobile Experience',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF1E3A8A),
          primary: const Color(0xFF1E3A8A),
          secondary: const Color(0xFF006C4A),
          error: const Color(0xFFDC2626),
          surface: const Color(0xFFF8FAFC),
        ),
        fontFamily: 'sans-serif',
      ),
      home: const OMRResponsiveHome(),
    );
  }
}

enum DevicePreset {
  iphone15Pro('iPhone 15 Pro', 393, 852, 44),
  pixel8('Google Pixel 8', 412, 915, 36),
  galaxyS24('Samsung S24', 380, 830, 32),
  fullscreen('Fullscreen Mobile', 0, 0, 0);

  final String label;
  final double width;
  final double height;
  final double cornerRadius;
  const DevicePreset(this.label, this.width, this.height, this.cornerRadius);
}

class OMRResponsiveHome extends StatefulWidget {
  const OMRResponsiveHome({super.key});

  @override
  State<OMRResponsiveHome> createState() => _OMRResponsiveHomeState();
}

class _OMRResponsiveHomeState extends State<OMRResponsiveHome> {
  DevicePreset _selectedDevice = DevicePreset.iphone15Pro;
  bool _isLandscape = false;
  bool _showFrame = true;
  double _zoomScale = 1.0;
  Key _webViewKey = UniqueKey();

  bool get _isNativeMobile {
    return !kIsWeb &&
        (defaultTargetPlatform == TargetPlatform.android ||
            defaultTargetPlatform == TargetPlatform.iOS);
  }

  void _reloadApp() {
    setState(() {
      _webViewKey = UniqueKey();
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Reloaded OMR Engine'),
        duration: Duration(seconds: 1),
        behavior: SnackBarBehavior.floating,
        backgroundColor: Color(0xFF1E3A8A),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    // If native Android or iOS, render pure fullscreen mobile UI
    if (_isNativeMobile) {
      return Scaffold(
        backgroundColor: const Color(0xFFF8FAFC),
        body: SafeArea(
          child: _buildMobileAppContent(),
        ),
      );
    }

    // On Web / Desktop, present the rich Mobile Device Studio
    return Scaffold(
      backgroundColor: const Color(0xFF0F172A), // Premium dark studio canvas
      body: SafeArea(
        child: Column(
          children: [
            _buildStudioToolbar(),
            Expanded(
              child: Center(
                child: SingleChildScrollView(
                  child: Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: _buildDeviceViewport(),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStudioToolbar() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: const BoxDecoration(
        color: Color(0xFF1E293B),
        border: Border(
          bottom: BorderSide(color: Color(0xFF334155), width: 1),
        ),
      ),
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 12,
        runSpacing: 8,
        children: [
          // Logo & Title
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: const Color(0xFF2563EB),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: const Text(
                  'FLUTTER',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w900,
                    fontSize: 10,
                    letterSpacing: 0.5,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              const Text(
                'OMR Mobile Simulator',
                style: TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                ),
              ),
            ],
          ),

          // Controls
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Device Selector
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10),
                decoration: BoxDecoration(
                  color: const Color(0xFF0F172A),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFF475569)),
                ),
                child: DropdownButtonHideUnderline(
                  child: DropdownButton<DevicePreset>(
                    value: _selectedDevice,
                    dropdownColor: const Color(0xFF1E293B),
                    icon: const Icon(Icons.keyboard_arrow_down, color: Colors.white70, size: 18),
                    style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600),
                    onChanged: (preset) {
                      if (preset != null) {
                        setState(() => _selectedDevice = preset);
                      }
                    },
                    items: DevicePreset.values.map((preset) {
                      return DropdownMenuItem(
                        value: preset,
                        child: Text(preset.label),
                      );
                    }).toList(),
                  ),
                ),
              ),

              const SizedBox(width: 8),

              // Orientation Toggle
              IconButton(
                icon: Icon(
                  _isLandscape ? Icons.screen_lock_landscape : Icons.screen_lock_portrait,
                  color: Colors.white70,
                  size: 20,
                ),
                tooltip: _isLandscape ? 'Portrait Mode' : 'Landscape Mode',
                onPressed: () {
                  setState(() => _isLandscape = !_isLandscape);
                },
              ),

              // Frame Toggle
              IconButton(
                icon: Icon(
                  _showFrame ? Icons.phone_android : Icons.crop_free,
                  color: _showFrame ? const Color(0xFF60A5FA) : Colors.white70,
                  size: 20,
                ),
                tooltip: _showFrame ? 'Hide Phone Frame' : 'Show Phone Frame',
                onPressed: () {
                  setState(() => _showFrame = !_showFrame);
                },
              ),

              // Zoom
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  IconButton(
                    icon: const Icon(Icons.remove, color: Colors.white70, size: 18),
                    tooltip: 'Zoom Out',
                    onPressed: _zoomScale > 0.8 ? () => setState(() => _zoomScale -= 0.1) : null,
                  ),
                  Text(
                    '${(_zoomScale * 100).toInt()}%',
                    style: const TextStyle(color: Colors.white70, fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                  IconButton(
                    icon: const Icon(Icons.add, color: Colors.white70, size: 18),
                    tooltip: 'Zoom In',
                    onPressed: _zoomScale < 1.2 ? () => setState(() => _zoomScale += 0.1) : null,
                  ),
                ],
              ),

              // Reload Button
              IconButton(
                icon: const Icon(Icons.refresh, color: Colors.white, size: 20),
                tooltip: 'Reload Engine',
                onPressed: _reloadApp,
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildDeviceViewport() {
    if (_selectedDevice == DevicePreset.fullscreen) {
      return Container(
        width: 440,
        height: 880,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(12),
          boxShadow: const [
            BoxShadow(color: Colors.black45, blurRadius: 20, offset: Offset(0, 10)),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: _buildMobileAppContent(),
      );
    }

    double baseWidth = _selectedDevice.width;
    double baseHeight = _selectedDevice.height;

    if (_isLandscape) {
      final temp = baseWidth;
      baseWidth = baseHeight;
      baseHeight = temp;
    }

    final double deviceWidth = baseWidth * _zoomScale;
    final double deviceHeight = baseHeight * _zoomScale;
    final double cornerRadius = _selectedDevice.cornerRadius * _zoomScale;

    if (!_showFrame) {
      return Container(
        width: deviceWidth,
        height: deviceHeight,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(cornerRadius),
          boxShadow: const [
            BoxShadow(color: Colors.black54, blurRadius: 24, offset: Offset(0, 12)),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: _buildMobileAppContent(),
      );
    }

    // Realistic Smartphone Chassis
    return Container(
      width: deviceWidth + (24 * _zoomScale),
      height: deviceHeight + (24 * _zoomScale),
      padding: EdgeInsets.all(12 * _zoomScale),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(cornerRadius + (12 * _zoomScale)),
        border: Border.all(
          color: const Color(0xFF475569),
          width: 3.5 * _zoomScale,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.6),
            blurRadius: 36,
            spreadRadius: 2,
            offset: const Offset(0, 16),
          ),
          BoxShadow(
            color: const Color(0xFF38BDF8).withValues(alpha: 0.08),
            blurRadius: 48,
            spreadRadius: 8,
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(cornerRadius),
        child: Container(
          color: const Color(0xFFF8FAFC),
          child: Column(
            children: [
              // Mobile Status Bar (Dynamic Island & Indicators)
              if (!_isLandscape) _buildMobileStatusBar(),
              Expanded(
                child: _buildMobileAppContent(),
              ),
              // Mobile Home Indicator Bar
              _buildHomeIndicator(),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildMobileStatusBar() {
    return Container(
      height: 38,
      padding: const EdgeInsets.symmetric(horizontal: 16),
      color: const Color(0xFF1E3A8A),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          // Time
          const Text(
            '9:41',
            style: TextStyle(
              color: Colors.white,
              fontWeight: FontWeight.w700,
              fontSize: 12,
              letterSpacing: -0.2,
            ),
          ),

          // Dynamic Island Notch
          Container(
            width: 80,
            height: 18,
            decoration: BoxDecoration(
              color: Colors.black87,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                Container(
                  width: 7,
                  height: 7,
                  margin: const EdgeInsets.only(right: 6),
                  decoration: const BoxDecoration(
                    color: Color(0xFF0F172A),
                    shape: BoxShape.circle,
                    boxShadow: [
                      BoxShadow(color: Color(0xFF38BDF8), blurRadius: 1),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // Status Icons
          const Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.signal_cellular_4_bar, color: Colors.white, size: 13),
              SizedBox(width: 4),
              Icon(Icons.wifi, color: Colors.white, size: 13),
              SizedBox(width: 4),
              Icon(Icons.battery_full, color: Colors.white, size: 14),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildHomeIndicator() {
    return Container(
      height: 16,
      color: const Color(0xFFF8FAFC),
      child: Center(
        child: Container(
          width: 120,
          height: 4,
          decoration: BoxDecoration(
            color: const Color(0xFF94A3B8),
            borderRadius: BorderRadius.circular(2),
          ),
        ),
      ),
    );
  }

  Widget _buildMobileAppContent() {
    return Column(
      children: [
        // Mobile App Header
        Container(
          height: 52,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          color: const Color(0xFF1E3A8A),
          child: Row(
            children: [
              Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(8),
                  boxShadow: const [
                    BoxShadow(color: Colors.black26, blurRadius: 2, offset: Offset(0, 1)),
                  ],
                ),
                child: const Center(
                  child: Text(
                    'NDC',
                    style: TextStyle(
                      color: Color(0xFF1E3A8A),
                      fontWeight: FontWeight.w900,
                      fontSize: 10,
                      letterSpacing: -0.5,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      'OMR Manager',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.3,
                      ),
                    ),
                    Text(
                      'NDC Academic Edition • 100% Offline',
                      style: TextStyle(
                        color: Color(0xFFDBEAFE),
                        fontSize: 9.5,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                icon: const Icon(Icons.refresh, color: Colors.white, size: 20),
                tooltip: 'Reload',
                onPressed: _reloadApp,
              ),
            ],
          ),
        ),

        // Embedded OMR Interface
        Expanded(
          child: OmrPlatformWebView(
            key: _webViewKey,
            onReload: _reloadApp,
          ),
        ),
      ],
    );
  }
}
