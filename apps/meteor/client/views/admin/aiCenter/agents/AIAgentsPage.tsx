import { AI_LICENSE_MODULE } from '@rocket.chat/ai-search';
import { Button, Callout, Stack, Text } from '@rocket.chat/fuselage';
import type { AiAgentSummary, AiEngineSeatCounts } from '@rocket.chat/rest-typings';
import { Page, PageHeader, PageScrollableContentWithShadow, PageSkeleton, useHasLicenseModule } from '@rocket.chat/ui-client';
import { usePermission, useRouter, useSetting, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FormEvent, ReactElement } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import AgentDetailsSection from './AgentDetailsSection';
import type { AgentFormMode } from './AgentFormSection';
import AgentFormSection, { getFormMode } from './AgentFormSection';
import AgentsListSection from './AgentsListSection';
import EnginesSummarySection from './EnginesSummarySection';
import { formatActionErrorMessage } from './refusalMessages';
import { useExperimentalEndpoint } from '../../../../hooks/useExperimentalEndpoint';
import NotAuthorizedPage from '../../../notAuthorized/NotAuthorizedPage';

const AI_AGENTS_QUERY_PREFIX = ['ai-center', 'agents'] as const;
const AI_AGENTS_QUERY_KEY = ['ai-center', 'agents', 'list'] as const;

const getSuccessMessageKey = (mode: AgentFormMode): 'AI_Agents_edit_success' | 'AI_Agents_retry_success' | 'AI_Agents_create_success' => {
	if (mode === 'edit') {
		return 'AI_Agents_edit_success';
	}
	if (mode === 'retry') {
		return 'AI_Agents_retry_success';
	}
	return 'AI_Agents_create_success';
};

const formatCapacityLine = (capacity: AiEngineSeatCounts['capacity'], t: ReturnType<typeof useTranslation>['t']): string => {
	if (capacity.notRegistered > 0) {
		return t('AI_Agents_capacity_line_with_unregistered', {
			total: capacity.total,
			used: capacity.usedByAgents,
			free: capacity.readyForNewAgent,
			notRegistered: capacity.notRegistered,
		});
	}
	return t('AI_Agents_capacity_line', {
		total: capacity.total,
		used: capacity.usedByAgents,
		free: capacity.readyForNewAgent,
	});
};

const canSubmitAgentForm = (params: {
	activeEngine: AiEngineSeatCounts | undefined;
	editTarget: AiAgentSummary | null;
	retryTarget: AiAgentSummary | null;
	editExpectedVersion: number | null;
	isEditInfoPending: boolean;
	editInfoError: unknown;
	name: string;
	instructions: string;
	selectedRooms: string[];
	selectedRoute: string;
	isSaving: boolean;
}): boolean => {
	const {
		activeEngine,
		editTarget,
		retryTarget,
		editExpectedVersion,
		isEditInfoPending,
		editInfoError,
		name,
		instructions,
		selectedRooms,
		selectedRoute,
		isSaving,
	} = params;
	if (!activeEngine || activeEngine.reportStale || isSaving) {
		return false;
	}
	if (instructions.trim().length === 0 || selectedRooms.length === 0) {
		return false;
	}
	if (editTarget) {
		return !isEditInfoPending && !editInfoError && editExpectedVersion !== null;
	}
	if (!retryTarget && !activeEngine.capacity.canCreate) {
		return false;
	}
	return name.trim().length > 0 && selectedRoute.length > 0;
};

const AIAgentsPage = (): ReactElement => {
	const { t } = useTranslation();
	const router = useRouter();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();

	const { data: hasAILicense, isPending: isLicensePending } = useHasLicenseModule(AI_LICENSE_MODULE);
	const canManageAiAgents = usePermission('manage-ai-agents');
	const agentsEnabled = useSetting('AI_Agents_Enabled', false);

	const listAgentsEndpoint = useExperimentalEndpoint('GET', '/experimental/ai-agents.list');
	const infoAgentEndpoint = useExperimentalEndpoint('GET', '/experimental/ai-agents.info');
	const createAgentEndpoint = useExperimentalEndpoint('POST', '/experimental/ai-agents.create');
	const retryAgentEndpoint = useExperimentalEndpoint('POST', '/experimental/ai-agents.retry');
	const updateAgentEndpoint = useExperimentalEndpoint('POST', '/experimental/ai-agents.update');
	const enableAgentEndpoint = useExperimentalEndpoint('POST', '/experimental/ai-agents.enable');
	const disableAgentEndpoint = useExperimentalEndpoint('POST', '/experimental/ai-agents.disable');

	const canQueryAgents = hasAILicense === true && canManageAiAgents && agentsEnabled === true;

	const {
		data,
		isPending: isListPending,
		isError,
	} = useQuery({
		queryKey: AI_AGENTS_QUERY_KEY,
		queryFn: () => listAgentsEndpoint(undefined as never),
		enabled: canQueryAgents,
	});

	const engines: AiEngineSeatCounts[] = useMemo(() => data?.engines ?? [], [data?.engines]);
	const agents: AiAgentSummary[] = useMemo(() => data?.agents ?? [], [data?.agents]);

	const [selectedEngineId, setSelectedEngineId] = useState<string>('');
	const [viewAgentId, setViewAgentId] = useState<string | null>(null);
	const [retryTarget, setRetryTarget] = useState<AiAgentSummary | null>(null);
	const [editTarget, setEditTarget] = useState<AiAgentSummary | null>(null);
	const [editExpectedVersion, setEditExpectedVersion] = useState<number | null>(null);
	const [populatedEditKey, setPopulatedEditKey] = useState<string | null>(null);
	const [name, setName] = useState('');
	const [instructions, setInstructions] = useState('');
	const [selectedRoute, setSelectedRoute] = useState('');
	const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
	const [selectedTools, setSelectedTools] = useState<string[]>([]);

	const formTarget = editTarget ?? retryTarget;

	const activeEngine = useMemo(
		() => engines.find((engine) => engine.engineId === (formTarget?.engineId ?? selectedEngineId)) ?? engines[0],
		[engines, formTarget?.engineId, selectedEngineId],
	);

	const {
		data: viewInfoData,
		isPending: isViewPending,
		error: viewError,
	} = useQuery({
		queryKey: ['ai-center', 'agents', 'info', viewAgentId],
		queryFn: () => infoAgentEndpoint({ agentId: viewAgentId as string }),
		enabled: canQueryAgents && Boolean(viewAgentId),
	});

	const {
		data: editInfoData,
		isPending: isEditInfoPending,
		error: editInfoError,
	} = useQuery({
		queryKey: ['ai-center', 'agents', 'info', editTarget?._id ?? null],
		queryFn: () => infoAgentEndpoint({ agentId: editTarget?._id as string }),
		enabled: canQueryAgents && Boolean(editTarget),
	});

	useEffect(() => {
		if (!editTarget || !editInfoData?.agent || editInfoData.agent._id !== editTarget._id) {
			return;
		}
		const key = `${editTarget._id}:${editInfoData.agent.headVersion ?? 'none'}`;
		if (populatedEditKey === key) {
			return;
		}
		setInstructions(editInfoData.agent.instructions ?? '');
		setSelectedRooms(editInfoData.agent.rooms);
		setSelectedTools(editInfoData.agent.tools);
		setEditExpectedVersion(editInfoData.agent.headVersion ?? null);
		setPopulatedEditKey(key);
	}, [editTarget, editInfoData, populatedEditKey]);

	useEffect(() => {
		if (!selectedEngineId && engines.length > 0) {
			setSelectedEngineId(engines[0].engineId);
		}
	}, [engines, selectedEngineId]);

	useEffect(() => {
		if (activeEngine && !selectedRoute && activeEngine.allowedRoutes.length > 0) {
			setSelectedRoute(activeEngine.allowedRoutes[0]);
		}
	}, [activeEngine, selectedRoute]);

	const resetForm = () => {
		setRetryTarget(null);
		setEditTarget(null);
		setEditExpectedVersion(null);
		setPopulatedEditKey(null);
		setName('');
		setInstructions('');
		setSelectedRooms([]);
		setSelectedTools([]);
	};

	const startEdit = (agent: AiAgentSummary) => {
		setRetryTarget(null);
		setEditTarget(agent);
		setEditExpectedVersion(null);
		setPopulatedEditKey(null);
		setName(agent.name ?? '');
		setInstructions('');
		setSelectedRooms(agent.rooms);
		setSelectedTools(agent.tools);
		if (agent.modelRoute) {
			setSelectedRoute(agent.modelRoute);
		}
	};

	const startRetry = (agent: AiAgentSummary) => {
		setEditTarget(null);
		setEditExpectedVersion(null);
		setPopulatedEditKey(null);
		setRetryTarget(agent);
		setName(agent.name ?? '');
		setSelectedRooms(agent.rooms);
		setSelectedTools(agent.tools);
		if (agent.modelRoute) {
			setSelectedRoute(agent.modelRoute);
		}
	};

	const saveMutation = useMutation({
		mutationFn: async () => {
			if (editTarget) {
				if (editExpectedVersion === null) {
					throw new Error('Agent revision version not loaded');
				}
				return updateAgentEndpoint({
					agentId: editTarget._id,
					expectedVersion: editExpectedVersion,
					instructions,
					rooms: selectedRooms,
					tools: selectedTools,
				});
			}
			if (retryTarget) {
				return retryAgentEndpoint({
					agentId: retryTarget._id,
					name,
					instructions,
					rooms: selectedRooms,
					tools: selectedTools,
					modelRoute: selectedRoute,
				});
			}
			if (!activeEngine) {
				throw new Error('No engine selected');
			}
			return createAgentEndpoint({
				engineId: activeEngine.engineId,
				name,
				instructions,
				rooms: selectedRooms,
				tools: selectedTools,
				modelRoute: selectedRoute,
			});
		},
		onSuccess: () => {
			const mode = getFormMode(editTarget, retryTarget);
			resetForm();
			void queryClient.invalidateQueries({ queryKey: AI_AGENTS_QUERY_PREFIX });
			dispatchToastMessage({
				type: 'success',
				message: t(getSuccessMessageKey(mode)),
			});
		},
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: formatActionErrorMessage(error) });
		},
	});

	const enableMutation = useMutation({
		mutationFn: ({ agentId, expectedVersion }: { agentId: string; expectedVersion: number }) =>
			enableAgentEndpoint({ agentId, expectedVersion }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: AI_AGENTS_QUERY_PREFIX });
			dispatchToastMessage({ type: 'success', message: t('AI_Agents_enable_success') });
		},
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: formatActionErrorMessage(error) });
		},
	});

	const disableMutation = useMutation({
		mutationFn: (agentId: string) => disableAgentEndpoint({ agentId }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: AI_AGENTS_QUERY_PREFIX });
			dispatchToastMessage({ type: 'success', message: t('AI_Agents_disable_success') });
		},
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: formatActionErrorMessage(error) });
		},
	});

	const toggleRoom = (roomId: string) => {
		setSelectedRooms((prev) => (prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId]));
	};

	const handleSelectEngine = (nextId: string) => {
		setSelectedEngineId(nextId);
		setSelectedRooms([]);
		setSelectedTools([]);
		const nextEngine = engines.find((e) => e.engineId === nextId);
		setSelectedRoute(nextEngine?.allowedRoutes[0] ?? '');
	};

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault();
		saveMutation.mutate();
	};

	const subscriptionHref = router.buildRoutePath({ name: 'subscription' });

	if (isLicensePending) {
		return <PageSkeleton />;
	}

	if (hasAILicense === false) {
		return (
			<Page background='tint'>
				<PageHeader title={t('AI_Agents')} onClickBack={() => router.navigate('/admin/ai-center')} />
				<PageScrollableContentWithShadow padding={24}>
					<Callout type='info' icon='stars' title={t('AI_Center_license_required_title')}>
						<Stack gap={12} align='start'>
							<Text>{t('AI_Center_license_required_description')}</Text>
							<Button is='a' href={subscriptionHref} size='small'>
								{t('View_options')}
							</Button>
						</Stack>
					</Callout>
				</PageScrollableContentWithShadow>
			</Page>
		);
	}

	if (!canManageAiAgents) {
		return <NotAuthorizedPage />;
	}

	if (agentsEnabled !== true) {
		return (
			<Page background='tint'>
				<PageHeader title={t('AI_Agents')} onClickBack={() => router.navigate('/admin/ai-center')} />
				<PageScrollableContentWithShadow padding={24}>
					<Callout type='info' title={t('AI_Agents_disabled_title')}>
						{t('AI_Agents_disabled_description')}
					</Callout>
				</PageScrollableContentWithShadow>
			</Page>
		);
	}

	const canSubmit = canSubmitAgentForm({
		activeEngine,
		editTarget,
		retryTarget,
		editExpectedVersion,
		isEditInfoPending,
		editInfoError,
		name,
		instructions,
		selectedRooms,
		selectedRoute,
		isSaving: saveMutation.isPending,
	});
	const roomOptions = formTarget?.roomOptions ?? activeEngine?.eligibleRooms ?? [];
	const visibleRoomIds = new Set(roomOptions.map((room) => room._id));
	const hiddenRoomCount = editTarget ? selectedRooms.filter((roomId) => !visibleRoomIds.has(roomId)).length : 0;
	const viewSummary = viewAgentId ? agents.find((agent) => agent._id === viewAgentId) : undefined;
	const viewEngine = viewSummary ? engines.find((engine) => engine.engineId === viewSummary.engineId) : activeEngine;
	const canEditViewed = viewSummary?.headVersion !== undefined && viewSummary.seatState === 'claimed';

	return (
		<Page background='tint'>
			<PageHeader title={t('AI_Agents')} onClickBack={() => router.navigate('/admin/ai-center')} />
			<PageScrollableContentWithShadow padding={24}>
				<Stack gap={24}>
					{isError && (
						<Callout type='danger' title={t('Error')}>
							{t('AI_Agents_load_error')}
						</Callout>
					)}

					<Stack is='section' gap={12}>
						<Text is='h2' fontScale='h3'>
							{t('AI_Agents_engines_heading')}
						</Text>
						<EnginesSummarySection engines={engines} isPending={isListPending} />
						{activeEngine && (
							<Text fontScale='p2' data-testid='ai-agents-capacity-line'>
								{formatCapacityLine(activeEngine.capacity, t)}
							</Text>
						)}
					</Stack>

					<AgentFormSection
						engines={engines}
						activeEngine={activeEngine}
						editTarget={editTarget}
						retryTarget={retryTarget}
						isEditInfoPending={isEditInfoPending}
						editInfoError={editInfoError}
						name={name}
						instructions={instructions}
						selectedRoute={selectedRoute}
						selectedRooms={selectedRooms}
						selectedTools={selectedTools}
						roomOptions={roomOptions}
						hiddenRoomCount={hiddenRoomCount}
						canSubmit={canSubmit}
						onSelectEngine={handleSelectEngine}
						onNameChange={setName}
						onInstructionsChange={setInstructions}
						onRouteChange={setSelectedRoute}
						onToolsChange={setSelectedTools}
						onToggleRoom={toggleRoom}
						onSubmit={handleSubmit}
						onCancel={resetForm}
					/>

					{viewAgentId && (
						<AgentDetailsSection
							agent={viewInfoData?.agent}
							summary={viewSummary}
							engine={viewEngine}
							isPending={isViewPending}
							error={viewError}
							onEdit={canEditViewed && viewSummary ? () => startEdit(viewSummary) : undefined}
							onClose={() => setViewAgentId(null)}
						/>
					)}

					<Stack is='section' gap={12}>
						<Text is='h2' fontScale='h3'>
							{t('AI_Agents_list_heading')}
						</Text>
						<AgentsListSection
							agents={agents}
							isMutatingStatus={disableMutation.isPending || enableMutation.isPending}
							onView={(agent) => setViewAgentId(agent._id)}
							onEdit={startEdit}
							onRetry={startRetry}
							onEnable={(agentId, expectedVersion) => enableMutation.mutate({ agentId, expectedVersion })}
							onDisable={(agentId) => disableMutation.mutate(agentId)}
						/>
					</Stack>
				</Stack>
			</PageScrollableContentWithShadow>
		</Page>
	);
};

export default AIAgentsPage;
