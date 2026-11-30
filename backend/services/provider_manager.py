"""Provider Manager & Chat Gateway.

Provides a unified interface to the provider factory and chat orchestration service.
Maintains full backward compatibility.
"""

from typing import Optional, AsyncGenerator, List, Dict, Any

from providers.factory import provider_factory
from services.chat_service import chat_service


class ProviderManager:
    """Facade for provider management and chat execution."""
    
    def __init__(self):
        self.factory = provider_factory
        self.chat = chat_service

    def _resolve(self, provider: str):
        return self.factory.get(provider)

    async def ask(
        self,
        message: str,
        history: Optional[list[dict]] = None,
        mode: str = "chat",
        provider: str = "gemini",
        model: Optional[str] = None,
        image_data: Optional[List[str]] = None,
        image_urls: Optional[List[str]] = None,
        rag_context: Optional[str] = None,
        use_tools: bool = False,
        response_language: Optional[str] = "km",
    ) -> dict:
        if (self.chat.is_doc_query(message) or mode == "document") and not rag_context:
            return await self.chat.execute_turn(
                message=message, history=history, mode=mode, provider=provider,
                model=model, image_data=image_data, image_urls=image_urls,
                use_tools=use_tools, response_language=response_language,
            )
        news_context = await self.chat.build_news_context(message, has_documents=bool(rag_context))
        if news_context:
            rag_context = "\n".join(part for part in (rag_context, news_context) if part)
        prov = self.factory.get(provider, model=model)
        return await prov.ask(
            message=message,
            history=history,
            mode=mode,
            image_data=image_data,
            image_urls=image_urls,
            rag_context=rag_context,
            use_tools=use_tools,
            response_language=response_language,
        )

    async def ask_stream(
        self,
        message: str,
        history: Optional[list[dict]] = None,
        mode: str = "chat",
        provider: str = "gemini",
        model: Optional[str] = None,
        image_data: Optional[List[str]] = None,
        image_urls: Optional[List[str]] = None,
        rag_context: Optional[str] = None,
        document_ids: Optional[List[str]] = None,
        use_tools: bool = False,
        response_language: Optional[str] = "km",
        attachment_note: Optional[str] = None,
    ) -> AsyncGenerator[str, None]:
        async for chunk in self.chat.execute_stream(
            message=message,
            history=history,
            mode=mode,
            provider=provider,
            model=model,
            image_data=image_data,
            image_urls=image_urls,
            document_ids=document_ids,
            rag_context=rag_context,
            use_tools=use_tools,
            response_language=response_language,
            attachment_note=attachment_note,
        ):
            yield chunk


provider_manager = ProviderManager()
