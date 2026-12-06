
"""Shared synchronization for pypdfium2 operations.

PDFium is not safe for concurrent use across threads in this service.
All PDFium operations must use this same lock.
"""

from threading import Lock

PDFIUM_LOCK = Lock()
