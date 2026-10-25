import 'dart:ui_web' as ui_web;
import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

class OmrPlatformWebView extends StatefulWidget {
  final VoidCallback? onReload;
  final Function(String base64Image)? onImageSelected;

  const OmrPlatformWebView({
    super.key,
    this.onReload,
    this.onImageSelected,
  });

  @override
  State<OmrPlatformWebView> createState() => _OmrPlatformWebViewState();
}

class _OmrPlatformWebViewState extends State<OmrPlatformWebView> {
  static const String viewType = 'omr-web-iframe';
  static bool _isRegistered = false;
  web.HTMLIFrameElement? _iframe;

  @override
  void initState() {
    super.initState();
    if (!_isRegistered) {
      ui_web.platformViewRegistry.registerViewFactory(
        viewType,
        (int viewId) {
          final iframe = web.HTMLIFrameElement()
            ..src = 'omr/index.html'
            ..style.border = 'none'
            ..style.width = '100%'
            ..style.height = '100%'
            ..setAttribute('allow', 'camera; microphone; clipboard-read; clipboard-write')
            ..setAttribute('playsinline', 'true');
          _iframe = iframe;
          return iframe;
        },
      );
      _isRegistered = true;
    }
  }

  void reload() {
    _iframe?.src = 'omr/index.html';
  }

  @override
  Widget build(BuildContext context) {
    return const HtmlElementView(viewType: viewType);
  }
}
