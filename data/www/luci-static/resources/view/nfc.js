'use strict';
'require view';
'require form';
'require uci';
'require fs';
'require poll';
'require ui';

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('nfc'),
			uci.load('wireless').catch(function() { return null; })
		]);
	},

	render: function() {
		var m = new form.Map('nfc', _('NFC 标签'),
			_('管理路由器内置 NFC 标签的内容：手机贴近路由器即可读取标签里的 Wi-Fi 或文本信息。'));

		var sc = m.section(form.TypedSection);
		sc.anonymous = true;
		sc.render = function() {
			var pre = E('pre', {
				'id': 'nfc_status',
				'style': 'white-space: pre-wrap; word-break: break-word; margin: 0; font-family: inherit; ' +
					'font-size: 13px; line-height: 1.75; font-variant-numeric: tabular-nums;'
			}, _('正在读取标签…'));

			function refresh() {
				return fs.exec('/usr/sbin/nfc', ['status']).then(function(res) {
					var txt = (res.stdout || '') + (res.stderr || '');
					pre.textContent = txt.trim() || _('没有返回内容');
				}).catch(function(err) {
					pre.textContent = _('读取标签失败：') + (err && err.message || err);
				});
			}

			var btnRefresh = E('button', {
				'class': 'cbi-button cbi-button-action',
				'type': 'button',
				'style': 'padding: 8px 18px; line-height: 1.4;',
				'click': function() {
					btnRefresh.disabled = true;
					refresh().finally(function() { btnRefresh.disabled = false; });
				}
			}, _('刷新状态'));

			var btnApply = E('button', {
				'class': 'cbi-button cbi-button-apply',
				'type': 'button',
				'style': 'padding: 8px 18px; line-height: 1.4;',
				'click': function() {
					btnApply.disabled = true;
					btnRefresh.disabled = true;
					return fs.exec('/usr/sbin/nfc', ['update']).then(function(res) {
						var out = ((res.stderr || '') + (res.stdout || '')).trim();
						if (res.code === 0)
							ui.addNotification(null, E('p', _('已按已保存的配置更新 NFC 标签') + (out ? '：' + out : '')), 'info');
						else
							ui.addNotification(null, E('p', _('更新失败：') + (out || _('未知错误'))), 'error');
						return refresh();
					}).catch(function(err) {
						ui.addNotification(null, E('p', _('更新失败：') + (err && err.message || err)), 'error');
					}).finally(function() {
						btnApply.disabled = false;
						btnRefresh.disabled = false;
					});
				}
			}, _('立即写入'));

			poll.add(refresh, 10);
			poll.start();

			return E('div', { 'class': 'cbi-section' }, [
				E('h3', { 'style': 'padding-bottom: 4px;' }, _('当前标签')),
				E('div', { 'style': 'padding: 0 16px 16px 16px;' }, [
					E('div', {
						'style': 'display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 4px 0 12px 0;'
					}, [btnRefresh, btnApply]),
					E('div', {
						'style': 'background: rgba(127, 127, 127, 0.08); border: 1px solid rgba(127, 127, 127, 0.22); ' +
							'border-radius: 8px; padding: 12px 14px;'
					}, [pre]),
					E('div', {
						'style': 'margin-top: 12px; padding: 8px 12px; border-left: 3px solid var(--primary-color, #5e72e4); ' +
							'background: rgba(94, 114, 228, 0.08); border-radius: 4px; font-size: 12.5px; line-height: 1.65; opacity: 0.88;'
					}, _('提示：任何手机贴近路由器都能读取标签里的内容，共享 Wi-Fi 时建议使用访客网络；路由器断电后标签内容仍然可读。'))
				])
			]);
		};

		var s = m.section(form.NamedSection, 'main', 'nfc', _('标签内容'));

		var o = s.option(form.ListValue, 'mode', _('模式'));
		o.value('off', _('关闭（不修改标签）'));
		o.value('clear', _('清空标签'));
		o.value('wifi', _('共享路由器的无线网络'));
		o.value('custom', _('自定义 Wi-Fi'));
		o.value('uri', _('打开网址'));
		o.value('text', _('显示文本'));
		o.default = 'off';
		o.rmempty = false;

		o = s.option(form.ListValue, 'iface', _('无线网络'));
		o.depends('mode', 'wifi');
		o.value('auto', _('自动选择（优先 5 GHz）'));
		uci.sections('wireless', 'wifi-iface').forEach(function(sec) {
			if (sec.mode !== 'ap' || !sec.ssid)
				return;
			var label = sec.ssid + (sec.device ? '（' + sec.device + '）' : '');
			if (sec.disabled === '1')
				label += _('（已停用）');
			o.value(sec['.name'], label);
		});
		o.default = 'auto';
		o.description = _('选择要分享的无线网络；选择「自动选择」时优先使用已启用的 5 GHz 网络，其次 2.4 GHz。');
		o.rmempty = false;

		o = s.option(form.Value, 'ssid', _('SSID（网络名称）'));
		o.depends('mode', 'custom');
		o.placeholder = 'MyWiFi';

		o = s.option(form.ListValue, 'encryption', _('加密方式'));
		o.depends('mode', 'custom');
		o.value('psk2', 'WPA2-PSK（AES）');
		o.value('sae-mixed', 'WPA2 / WPA3 混合');
		o.value('sae', 'WPA3-SAE（按 WPA2 兼容方式写入）');
		o.value('psk-mixed', 'WPA / WPA2 混合');
		o.value('psk', 'WPA-PSK');
		o.value('none', _('无密码（开放网络）'));
		o.default = 'psk2';
		o.rmempty = false;

		o = s.option(form.Value, 'key', _('Wi-Fi 密码'));
		o.depends('mode', 'custom');
		o.password = true;
		o.description = _('8–64 位密码；开放网络可不填。');

		o = s.option(form.Value, 'url', _('网址'));
		o.depends('mode', 'uri');
		o.placeholder = 'https://example.com';
		o.description = _('手机贴近后打开该网址（需要以 https:// 等协议开头）。');

		o = s.option(form.Value, 'text', _('文本内容'));
		o.depends('mode', 'text');
		o.description = _('手机贴近后显示这段文本。');

		return m.render();
	}
});
