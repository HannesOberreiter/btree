import UIKit
import WebKit

func printView(webView: WKWebView){
    let printController = UIPrintInteractionController.shared

    let printInfo = UIPrintInfo(dictionary:nil)
    printInfo.outputType = UIPrintInfo.OutputType.general
    printInfo.jobName = webView.title.flatMap { $0.isEmpty ? nil : $0 } ?? "b.tree"
    printInfo.duplex = UIPrintInfo.Duplex.none
    printInfo.orientation = UIPrintInfo.Orientation.portrait

    printController.printPageRenderer = UIPrintPageRenderer()
          
    printController.printPageRenderer?.addPrintFormatter(webView.viewPrintFormatter(), startingAtPageAt: 0)

    printController.printInfo = printInfo
    printController.showsNumberOfCopies = true
    printController.present(animated: true) { _, _, _ in
        // Send afterprint, so that the web app can close its print window.
        webView.evaluateJavaScript("window.dispatchEvent(new Event('afterprint'));")
    }
}
