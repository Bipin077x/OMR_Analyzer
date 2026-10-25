import 'package:flutter/material.dart';

class OmrPlatformWebView extends StatelessWidget {
  final VoidCallback? onReload;
  final Function(String base64Image)? onImageSelected;

  const OmrPlatformWebView({
    super.key,
    this.onReload,
    this.onImageSelected,
  });

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: Text('OMR View not supported on this platform'),
    );
  }
}
