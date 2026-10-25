import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:webview_flutter/webview_flutter.dart';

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
  late final WebViewController _webController;
  final ImagePicker _picker = ImagePicker();
  bool _isLoading = true;
  double _loadProgress = 0.0;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _initWebViewController();
  }

  void _initWebViewController() {
    _webController = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFFF8FAFC))
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (int progress) {
            if (mounted) {
              setState(() {
                _loadProgress = progress / 100.0;
              });
            }
          },
          onPageStarted: (String url) {
            if (mounted) {
              setState(() {
                _isLoading = true;
                _errorMessage = null;
              });
            }
          },
          onPageFinished: (String url) {
            if (mounted) {
              setState(() {
                _isLoading = false;
              });
            }
          },
          onWebResourceError: (WebResourceError error) {
            if (error.isForMainFrame ?? true) {
              if (mounted) {
                setState(() {
                  _isLoading = false;
                  _errorMessage = error.description;
                });
              }
            }
          },
        ),
      )
      ..addJavaScriptChannel(
        'NativeAppBridge',
        onMessageReceived: (JavaScriptMessage message) {
          _handleJsBridgeMessage(message.message);
        },
      )
      ..loadFlutterAsset('assets/www/index.html');
  }

  void _handleJsBridgeMessage(String jsonStr) async {
    try {
      final data = jsonDecode(jsonStr);
      final action = data['action'] as String?;

      if (action == 'pickImage') {
        final source = data['source'] == 'camera' ? ImageSource.camera : ImageSource.gallery;
        final picked = await _picker.pickImage(source: source, imageQuality: 92);
        if (picked != null) {
          final bytes = await picked.readAsBytes();
          final b64 = base64Encode(bytes);
          final callback = data['callback'] ?? 'window.onNativeImageReceived';
          await _webController.runJavaScript("$callback('data:image/jpeg;base64,$b64')");
        }
      } else if (action == 'shareCsv') {
        final csvContent = data['content'] as String? ?? '';
        final filename = data['filename'] as String? ?? 'OMR_Grades_Report.csv';
        final tempDir = await getTemporaryDirectory();
        final file = File('${tempDir.path}/$filename');
        await file.writeAsString(csvContent, encoding: utf8);
        await SharePlus.instance.share(
          ShareParams(
            files: [XFile(file.path)],
            subject: 'OMR Manager - Graded Exam Results',
          ),
        );
      } else if (action == 'showToast') {
        final msg = data['message'] as String? ?? '';
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(msg),
              behavior: SnackBarBehavior.floating,
              backgroundColor: const Color(0xFF1E3A8A),
            ),
          );
        }
      }
    } catch (e) {
      debugPrint('Bridge dispatch error: $e');
    }
  }

  void reload() {
    _webController.reload();
  }

  @override
  Widget build(BuildContext context) {
    if (_errorMessage != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline, size: 48, color: Color(0xFFDC2626)),
              const SizedBox(height: 12),
              const Text(
                'Failed to load OMR Engine',
                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
              ),
              const SizedBox(height: 6),
              Text(
                _errorMessage!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12, color: Colors.grey),
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF1E3A8A),
                  foregroundColor: Colors.white,
                ),
                icon: const Icon(Icons.refresh),
                label: const Text('Retry'),
                onPressed: () {
                  _webController.loadFlutterAsset('assets/www/index.html');
                },
              ),
            ],
          ),
        ),
      );
    }

    return Stack(
      children: [
        WebViewWidget(controller: _webController),
        if (_isLoading)
          LinearProgressIndicator(
            value: _loadProgress > 0 ? _loadProgress : null,
            backgroundColor: const Color(0xFFDBEAFE),
            color: const Color(0xFF1E3A8A),
            minHeight: 3,
          ),
      ],
    );
  }
}
