import { Component, ViewEncapsulation, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EventType, Router, RouterOutlet, type Event } from '@angular/router';
import { filter, take } from 'rxjs';
import { UrlTagCaptureService } from './services/url-tag-capture.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.component.html',
  encapsulation: ViewEncapsulation.None
})
export class AppComponent {
  private readonly urlTagCaptureService = inject(UrlTagCaptureService);

  constructor() {
    inject(Router)
      .events.pipe(
        filter((event: Event) => event.type === EventType.NavigationEnd),
        take(1),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        this.urlTagCaptureService.captureAndClearTag();
      });
  }
}
